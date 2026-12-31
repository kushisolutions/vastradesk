import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Search,
  Plus,
  Minus,
  Trash2,
  ShoppingBag,
  Store,
  Zap,
  Calendar,
  Loader2,
  ArrowLeft,
  Star,
  Clock,
  CheckCircle2,
  Sparkles,
  Phone,
  User,
} from 'lucide-react';
import { apiFetch } from '../lib/apiClient';
import { GarmentIcon } from '../components/GarmentIcon';
import { VastraDeskWordmark } from '../components/VastraDeskWordmark';
import { getPlanTierVisual } from '../lib/planTierTheme';
import { LanguageSwitch, pickLabel, useLanguage } from '../lib/useLanguage';
import { tr } from '../lib/i18n';
import { toast } from '../components/Toast';

interface PublicCustomerOrderPageProps {
  initialStoreCode?: string;
  onNavigate: (path: string) => void;
}

interface PublicStoreSummary {
  id: string;
  name: string;
  storeCode: string;
  planTier?: string;
  phone: string;
  address: string;
  expressFee: number;
  gstEnabled: boolean;
  gstRate: number;
  gstInclusive: boolean;
}

interface PublicGarmentRate {
  rateId: string;
  serviceId: string;
  serviceName: string;
  serviceNameTe?: string | null;
  serviceSlug: string;
  basePrice: number;
}

interface PublicGarment {
  id: string;
  categoryId: string;
  categoryName: string;
  categoryNameTe?: string | null;
  categorySlug: string;
  name: string;
  nameTe?: string | null;
  slug: string;
  imageUrl?: string | null;
  isPopular: boolean;
  defaultTurnaroundDays: number;
  rates: PublicGarmentRate[];
}

interface PublicCategory {
  id: string;
  name: string;
  nameTe?: string | null;
  slug: string;
  sortOrder: number;
}

interface PublicDeliverySlot {
  date: string;
  totalBooked: number;
  expressBooked: number;
  totalLimit: number;
  expressLimit: number;
  totalRemaining: number | null;
  expressRemaining: number | null;
  isFull: boolean;
  isExpressFull: boolean;
}

interface CustomerCartItem {
  lineKey: string;
  rateId: string;
  garmentId: string;
  garmentName: string;
  garmentNameTe?: string | null;
  imageUrl?: string | null;
  garmentSlug?: string | null;
  serviceName: string;
  serviceNameTe?: string | null;
  unitPrice: number;
  quantity: number;
}

const RECENT_CUSTOMER_KEY = 'vastradesk_customer_recent_garments_v1';

function addDaysIsoDate(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

export const PublicCustomerOrderPage: React.FC<PublicCustomerOrderPageProps> = ({
  initialStoreCode,
  onNavigate,
}) => {
  const { lang, setLang } = useLanguage();

  const [stores, setStores] = useState<PublicStoreSummary[]>([]);
  const [selectedStoreCode, setSelectedStoreCode] = useState<string>(initialStoreCode || '');
  const [storeInfo, setStoreInfo] = useState<PublicStoreSummary | null>(null);
  const [categories, setCategories] = useState<PublicCategory[]>([]);
  const [garments, setGarments] = useState<PublicGarment[]>([]);
  const [deliverySlots, setDeliverySlots] = useState<PublicDeliverySlot[]>([]);

  const [loadingStores, setLoadingStores] = useState(true);
  const [loadingCatalog, setLoadingCatalog] = useState(false);
  const [catalogError, setCatalogError] = useState('');

  const [activeCategory, setActiveCategory] = useState<string>('POPULAR');
  const [searchQuery, setSearchQuery] = useState('');
  const [visibleLimit, setVisibleLimit] = useState(36);

  const [selectedGarmentId, setSelectedGarmentId] = useState<string | null>(null);
  const [cardSelectedRateId, setCardSelectedRateId] = useState<Record<string, string>>({});
  const [cardQty, setCardQty] = useState<Record<string, number>>({});

  const [recentGarmentIds, setRecentGarmentIds] = useState<string[]>(() => {
    try {
      const raw = window.localStorage.getItem(RECENT_CUSTOMER_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  });

  const [cart, setCart] = useState<CustomerCartItem[]>([]);
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [customerNotes, setCustomerNotes] = useState('');
  const [expressDelivery, setExpressDelivery] = useState(false);
  const [deliveryDate, setDeliveryDate] = useState<string>(() => addDaysIsoDate(3));
  const [submitting, setSubmitting] = useState(false);

  const recordRecent = useCallback((garmentId: string) => {
    setRecentGarmentIds((prev) => {
      const next = [garmentId, ...prev.filter((id) => id !== garmentId)].slice(0, 16);
      try {
        window.localStorage.setItem(RECENT_CUSTOMER_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  useEffect(() => {
    let active = true;
    setLoadingStores(true);
    apiFetch('/api/v1/public/stores')
      .then((res) => {
        if (!active) return;
        const list: PublicStoreSummary[] = Array.isArray(res) ? res : [];
        setStores(list);
        if (!initialStoreCode && list.length > 0) {
          setSelectedStoreCode(list[0].storeCode);
        }
      })
      .catch(() => {
        if (active) setStores([]);
      })
      .finally(() => {
        if (active) setLoadingStores(false);
      });
    return () => {
      active = false;
    };
  }, [initialStoreCode]);

  useEffect(() => {
    if (!selectedStoreCode) return;
    let active = true;
    setLoadingCatalog(true);
    setCatalogError('');
    setCart([]);

    apiFetch(`/api/v1/public/stores/${encodeURIComponent(selectedStoreCode)}/catalog`)
      .then((res) => {
        if (!active) return;
        setStoreInfo(res?.store || null);
        setCategories(Array.isArray(res?.categories) ? res.categories : []);
        const loadedGarments: PublicGarment[] = Array.isArray(res?.garments) ? res.garments : [];
        setGarments(loadedGarments);
        setDeliverySlots(
          Array.isArray(res?.deliverySlots?.slots) ? res.deliverySlots.slots : [],
        );

        const defaultRateSelections: Record<string, string> = {};
        const defaultQtys: Record<string, number> = {};
        for (const g of loadedGarments) {
          if (g.rates.length > 0) {
            defaultRateSelections[g.id] = g.rates[0].rateId;
            defaultQtys[g.id] = 1;
          }
        }
        setCardSelectedRateId(defaultRateSelections);
        setCardQty(defaultQtys);
      })
      .catch((err: any) => {
        if (!active) return;
        setCatalogError(err?.message || 'Unable to load store catalogue.');
        setGarments([]);
      })
      .finally(() => {
        if (active) setLoadingCatalog(false);
      });

    return () => {
      active = false;
    };
  }, [selectedStoreCode]);

  useEffect(() => {
    setVisibleLimit(36);
  }, [activeCategory, searchQuery]);

  const recentOrderMap = useMemo(() => {
    const map = new Map<string, number>();
    recentGarmentIds.forEach((id, i) => map.set(id, i));
    return map;
  }, [recentGarmentIds]);

  const filteredGarments = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = garments.filter((g) => {
      const searchMatch =
        !q ||
        g.name.toLowerCase().includes(q) ||
        (g.nameTe || '').toLowerCase().includes(q) ||
        g.categoryName.toLowerCase().includes(q) ||
        (g.categoryNameTe || '').toLowerCase().includes(q);
      if (!searchMatch) return false;

      if (q) return true;
      if (activeCategory === 'ALL') return true;
      if (activeCategory === 'POPULAR') {
        const hasPop = garments.some((x) => x.isPopular);
        return hasPop ? g.isPopular : true;
      }
      if (activeCategory === 'RECENT') return recentOrderMap.has(g.id);
      return g.categorySlug === activeCategory || g.categoryId === activeCategory;
    });

    if (activeCategory === 'RECENT' && !q) {
      return [...list].sort(
        (a, b) => (recentOrderMap.get(a.id) ?? 999) - (recentOrderMap.get(b.id) ?? 999),
      );
    }
    return list;
  }, [garments, searchQuery, activeCategory, recentOrderMap]);

  const visibleGarments = useMemo(
    () => filteredGarments.slice(0, visibleLimit),
    [filteredGarments, visibleLimit],
  );

  const handleAddToCart = (garment: PublicGarment) => {
    const rateId = cardSelectedRateId[garment.id] || garment.rates[0]?.rateId;
    const rate = garment.rates.find((r) => r.rateId === rateId) || garment.rates[0];
    if (!rate) return;

    const qty = Math.max(1, cardQty[garment.id] || 1);
    const lineKey = `${garment.id}::${rate.rateId}`;
    recordRecent(garment.id);
    setSelectedGarmentId(garment.id);

    setCart((prev) => {
      const idx = prev.findIndex((c) => c.lineKey === lineKey);
      if (idx >= 0) {
        return prev.map((c, i) => (i === idx ? { ...c, quantity: c.quantity + qty } : c));
      }
      return [
        ...prev,
        {
          lineKey,
          rateId: rate.rateId,
          garmentId: garment.id,
          garmentName: garment.name,
          garmentNameTe: garment.nameTe,
          imageUrl: garment.imageUrl,
          garmentSlug: garment.slug,
          serviceName: rate.serviceName,
          serviceNameTe: rate.serviceNameTe,
          unitPrice: rate.basePrice,
          quantity: qty,
        },
      ];
    });

    toast.success(
      `Added ${qty}x ${pickLabel(garment.name, garment.nameTe, lang)}`,
      pickLabel(rate.serviceName, rate.serviceNameTe, lang),
    );
  };

  const handleCartQtyChange = (lineKey: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((c) => (c.lineKey === lineKey ? { ...c, quantity: c.quantity + delta } : c))
        .filter((c) => c.quantity > 0),
    );
  };

  const totals = useMemo(() => {
    const totalPieces = cart.reduce((acc, item) => acc + item.quantity, 0);
    const subtotal = cart.reduce((acc, item) => acc + item.unitPrice * item.quantity, 0);
    const expressUnit = Math.max(0, Number(storeInfo?.expressFee ?? 40));
    const expressSlabs = totalPieces > 0 ? Math.ceil(totalPieces / 10) : 0;
    const expressFee = expressDelivery && totalPieces > 0 ? expressSlabs * expressUnit : 0;
    const preTax = subtotal + expressFee;
    const gstEnabled = Boolean(storeInfo?.gstEnabled);
    const gstRate = Number(storeInfo?.gstRate ?? 18);
    const gstInclusive = Boolean(storeInfo?.gstInclusive);
    let gstAmount = 0;
    let grandTotal = preTax;

    if (gstEnabled && gstRate > 0 && preTax > 0) {
      if (gstInclusive) {
        gstAmount = Number((preTax - preTax / (1 + gstRate / 100)).toFixed(2));
        grandTotal = Number(preTax.toFixed(2));
      } else {
        gstAmount = Number(((preTax * gstRate) / 100).toFixed(2));
        grandTotal = Number((preTax + gstAmount).toFixed(2));
      }
    }

    return { totalPieces, subtotal, expressFee, gstAmount, grandTotal };
  }, [cart, expressDelivery, storeInfo]);

  const handleExpressToggle = (nextExpress: boolean) => {
    setExpressDelivery(nextExpress);
    setDeliveryDate(addDaysIsoDate(nextExpress ? 2 : 3));
  };

  const handleSubmitOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedStoreCode) return;
    if (cart.length === 0) {
      toast.error('Cart is empty', 'Please add at least one garment.');
      return;
    }
    const cleanPhone = customerPhone.replace(/\D/g, '');
    if (cleanPhone.length < 10) {
      toast.error('Invalid mobile', 'Enter a valid 10-digit WhatsApp/mobile number.');
      return;
    }
    if (!customerName.trim()) {
      toast.error('Name required', 'Please enter your name.');
      return;
    }

    setSubmitting(true);
    try {
      const created = await apiFetch(
        `/api/v1/public/stores/${encodeURIComponent(selectedStoreCode)}/orders`,
        {
          method: 'POST',
          body: JSON.stringify({
            customerName: customerName.trim(),
            customerPhone: cleanPhone,
            expectedDeliveryAt: deliveryDate ? `${deliveryDate}T18:00:00.000+05:30` : undefined,
            expressDelivery,
            notes: customerNotes.trim() || undefined,
            items: cart.map((item) => ({
              rateId: item.rateId,
              quantity: item.quantity,
            })),
          }),
        },
      );

      toast.success(
        `Order ${created?.orderNumber || ''} placed!`,
        'Redirecting to your digital receipt...',
      );
      if (created?.publicToken) {
        onNavigate(`/track/${created.publicToken}`);
      } else {
        setCart([]);
      }
    } catch (err: any) {
      toast.error('Order failed', err?.message || 'Could not place order. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-slate-900">
      {/* Sticky Top Header */}
      <header className="sticky top-0 z-40 bg-white border-b border-slate-200/80">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => onNavigate('/')}
              className="p-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700"
              aria-label="Back to home"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <img
              src="/favicon.svg"
              alt="VastraDesk"
              className="w-8 h-8 object-contain shrink-0 select-none"
            />
            <div>
              <h1 className="text-base sm:text-lg font-extrabold text-slate-900 leading-tight flex items-center gap-1.5 flex-wrap">
                <span>{storeInfo?.name || <VastraDeskWordmark />}</span>
                {storeInfo?.storeCode && (
                  <span className="ml-1 px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-700 text-[11px] font-bold">
                    {storeInfo.storeCode}
                  </span>
                )}
                {getPlanTierVisual(storeInfo?.planTier).emoji && (
                  <span
                    title={getPlanTierVisual(storeInfo?.planTier).title}
                    className="text-lg sm:text-xl leading-none shrink-0 select-none"
                  >
                    {getPlanTierVisual(storeInfo?.planTier).emoji}
                  </span>
                )}
              </h1>
              <p className="text-[11px] text-slate-500">
                {lang === 'te'
                  ? 'ఆన్‌లైన్ లాండ్రీ & డ్రై క్లీనింగ్ ఆర్డర్'
                  : 'Online Laundry & Dry Cleaning Order'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {stores.length > 1 && (
              <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 max-w-full min-w-0">
                <Store className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                <select
                  value={selectedStoreCode}
                  onChange={(e) => {
                    const nextCode = e.target.value;
                    setSelectedStoreCode(nextCode);
                    onNavigate(`/order/${nextCode}`);
                  }}
                  className="bg-transparent text-xs font-bold text-slate-800 focus:outline-none max-w-[170px] sm:max-w-none truncate"
                >
                  {stores.map((s) => (
                    <option key={s.id} value={s.storeCode}>
                      {s.name} ({s.storeCode})
                    </option>
                  ))}
                </select>
              </div>
            )}

            <LanguageSwitch lang={lang} onChange={setLang} compact />
          </div>
        </div>
      </header>

      <main className="max-w-[1440px] mx-auto px-3 sm:px-6 py-4 sm:py-6 pb-24 lg:pb-8 grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-6 items-start overflow-x-clip">
        {/* Left: Catalogue Explorer */}
        <div className="lg:col-span-8 space-y-4">
          {/* Search + Category Pills */}
          <div className="bg-white border border-slate-200/80 rounded-3xl p-4 sm:p-5 shadow-2xs space-y-3.5">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 left-3.5 top-1/2 -translate-y-1/2 absolute pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={
                  lang === 'te'
                    ? 'చొక్కా, పట్టు చీర, దుప్పటి... పేరు ద్వారా వెతకండి'
                    : 'Search garments in English or తెలుగు (e.g. Pattu Saree, పట్టు చీర)...'
                }
                className="w-full pl-10 pr-4 py-2.5 rounded-2xl border border-slate-200 bg-white text-xs sm:text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500/25 focus:border-indigo-500"
              />
            </div>

            <div className="flex items-center gap-2 overflow-x-auto pb-1">
              <button
                type="button"
                onClick={() => setActiveCategory('POPULAR')}
                className={`px-3.5 py-1.5 rounded-full text-xs font-bold border whitespace-nowrap shrink-0 inline-flex items-center gap-1 transition ${
                  activeCategory === 'POPULAR' && !searchQuery.trim()
                    ? 'bg-[#4F46E5] text-white border-[#4F46E5]'
                    : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                }`}
              >
                <Star className="w-3.5 h-3.5" />
                <span>{lang === 'te' ? 'ప్రముఖమైనవి' : 'Popular'}</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveCategory('ALL')}
                className={`px-3.5 py-1.5 rounded-full text-xs font-bold border whitespace-nowrap shrink-0 transition ${
                  activeCategory === 'ALL' && !searchQuery.trim()
                    ? 'bg-[#4F46E5] text-white border-[#4F46E5]'
                    : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                }`}
              >
                {lang === 'te' ? 'అన్నీ (All)' : 'All Garments'}
              </button>

              {recentGarmentIds.length > 0 && (
                <button
                  type="button"
                  onClick={() => setActiveCategory('RECENT')}
                  className={`px-3.5 py-1.5 rounded-full text-xs font-bold border whitespace-nowrap shrink-0 inline-flex items-center gap-1 transition ${
                    activeCategory === 'RECENT' && !searchQuery.trim()
                      ? 'bg-[#4F46E5] text-white border-[#4F46E5]'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <Clock className="w-3.5 h-3.5" />
                  <span>{lang === 'te' ? 'ఇటీవలి' : 'Recent'}</span>
                </button>
              )}

              {categories.map((cat) => {
                const active = activeCategory === cat.slug && !searchQuery.trim();
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setActiveCategory(cat.slug)}
                    className={`px-3.5 py-1.5 rounded-full text-xs font-semibold border whitespace-nowrap shrink-0 transition ${
                      active
                        ? 'bg-[#4F46E5] text-white border-[#4F46E5]'
                        : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    {pickLabel(cat.name, cat.nameTe, lang)}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Garment Cards Grid */}
          {loadingStores || loadingCatalog ? (
            <div className="bg-white border border-slate-200/80 rounded-3xl p-12 flex flex-col items-center justify-center gap-2 text-slate-500">
              <Loader2 className="w-6 h-6 animate-spin text-indigo-600" />
              <p className="text-xs font-semibold">Loading laundry catalogue...</p>
            </div>
          ) : catalogError ? (
            <div className="bg-rose-50 border border-rose-200 rounded-3xl p-6 text-center text-xs font-semibold text-rose-700">
              {catalogError}
            </div>
          ) : visibleGarments.length === 0 ? (
            <div className="bg-white border border-dashed border-slate-200 rounded-3xl p-10 text-center text-xs text-slate-500">
              No garments found for this search/category.
            </div>
          ) : (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3 sm:gap-3.5">
                {visibleGarments.map((g) => {
                  const chosenRateId = cardSelectedRateId[g.id] || g.rates[0]?.rateId;
                  const chosenRate =
                    g.rates.find((r) => r.rateId === chosenRateId) || g.rates[0];
                  const qty = cardQty[g.id] || 1;
                  const inCartCount = cart
                    .filter((c) => c.garmentId === g.id)
                    .reduce((sum, c) => sum + c.quantity, 0);
                  const isHighlighted = selectedGarmentId === g.id || inCartCount > 0;
                  const primaryName = pickLabel(g.name, g.nameTe, lang);
                  const secondaryName = lang === 'te' ? g.name : g.nameTe;

                  return (
                    <div
                      key={g.id}
                      className={`rounded-3xl border bg-white p-3.5 flex flex-col justify-between gap-3 transition ${
                        isHighlighted
                          ? 'border-[#4F46E5] ring-2 ring-indigo-500/15 shadow-sm'
                          : 'border-slate-200/90 hover:border-slate-300'
                      }`}
                    >
                      <div className="space-y-2.5">
                        <div className="relative h-36 rounded-2xl bg-white border border-slate-100 flex items-center justify-center overflow-hidden">
                          <GarmentIcon
                            name={g.name}
                            imageUrl={g.imageUrl}
                            slug={g.slug}
                            className="w-full h-full border-0 shadow-none bg-white"
                          />
                          {inCartCount > 0 && (
                            <span className="absolute top-2 right-2 px-2 py-0.5 rounded-full bg-emerald-600 text-white text-[10px] font-bold inline-flex items-center gap-1">
                              <CheckCircle2 className="w-3 h-3" />
                              <span>{inCartCount} in cart</span>
                            </span>
                          )}
                          {g.isPopular && (
                            <span className="absolute top-2 left-2 px-2 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-amber-700 text-[10px] font-bold inline-flex items-center gap-0.5">
                              <Sparkles className="w-2.5 h-2.5" />
                              <span>Popular</span>
                            </span>
                          )}
                        </div>

                        <div>
                          <h3 className="text-sm font-extrabold text-slate-900 leading-snug">
                            {primaryName}
                          </h3>
                          {secondaryName && (
                            <p className="text-xs font-semibold text-indigo-700/85">
                              {secondaryName}
                            </p>
                          )}
                        </div>

                        {/* Mapped Services Selector */}
                        <div className="space-y-1.5">
                          <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                            {lang === 'te' ? 'అందుబాటులో ఉన్న సేవలు' : 'Available Services'}
                          </p>
                          <div className="flex flex-wrap gap-1.5">
                            {g.rates.map((r) => {
                              const active = r.rateId === chosenRate?.rateId;
                              return (
                                <button
                                  key={r.rateId}
                                  type="button"
                                  onClick={() =>
                                    setCardSelectedRateId((prev) => ({
                                      ...prev,
                                      [g.id]: r.rateId,
                                    }))
                                  }
                                  className={`px-2 py-1 rounded-lg border text-[11px] font-semibold transition tabular-nums ${
                                    active
                                      ? 'bg-indigo-50 border-indigo-500 text-indigo-800'
                                      : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                                  }`}
                                >
                                  {pickLabel(r.serviceName, r.serviceNameTe, lang)} · ₹{r.basePrice}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      </div>

                      {/* Price + Quantity + Add to Cart */}
                      <div className="pt-2.5 border-t border-slate-100 space-y-2.5">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-extrabold text-slate-900 tabular-nums">
                            {chosenRate && chosenRate.basePrice > 0
                              ? `₹${chosenRate.basePrice * qty}`
                              : '₹0'}
                            <span className="text-[10px] font-medium text-slate-400 ml-1">
                              (₹{chosenRate?.basePrice ?? 0}/pc)
                            </span>
                          </span>

                          <div className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-1.5 py-1">
                            <button
                              type="button"
                              onClick={() =>
                                setCardQty((prev) => ({
                                  ...prev,
                                  [g.id]: Math.max(1, (prev[g.id] || 1) - 1),
                                }))
                              }
                              aria-label="Decrease quantity"
                              className="p-1 rounded-lg hover:bg-white text-slate-700"
                            >
                              <Minus className="w-3 h-3" />
                            </button>
                            <span className="w-5 text-center text-xs font-extrabold tabular-nums">
                              {qty}
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                setCardQty((prev) => ({
                                  ...prev,
                                  [g.id]: (prev[g.id] || 1) + 1,
                                }))
                              }
                              aria-label="Increase quantity"
                              className="p-1 rounded-lg hover:bg-white text-slate-700"
                            >
                              <Plus className="w-3 h-3" />
                            </button>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => handleAddToCart(g)}
                          className="w-full py-2 px-3 rounded-xl bg-[#4F46E5] hover:bg-indigo-700 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 transition"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>{lang === 'te' ? 'కార్ట్‌లో చేర్చు' : 'Add to Cart'}</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              {filteredGarments.length > visibleLimit && (
                <div className="text-center pt-1">
                  <button
                    type="button"
                    onClick={() => setVisibleLimit((prev) => prev + 36)}
                    className="px-5 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700 shadow-2xs"
                  >
                    Show More ({filteredGarments.length - visibleLimit} remaining)
                  </button>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Right: Order Cart & Checkout */}
        <form
          id="customer-order-cart"
          onSubmit={handleSubmitOrder}
          className="lg:col-span-4 bg-white border border-slate-200/80 rounded-3xl p-4 sm:p-5 shadow-2xs space-y-4 lg:sticky lg:top-20 scroll-mt-20"
        >
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2">
              <ShoppingBag className="w-4 h-4 text-indigo-600" />
              <h2 className="text-sm font-extrabold text-slate-900">
                {lang === 'te' ? 'మీ లాండ్రీ కార్ట్' : 'Your Laundry Cart'}
              </h2>
            </div>
            <span className="px-2.5 py-0.5 rounded-full bg-indigo-50 text-indigo-700 text-xs font-bold tabular-nums">
              {totals.totalPieces} pcs
            </span>
          </div>

          {cart.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-200 py-6 px-4 text-center text-xs text-slate-400">
              {lang === 'te'
                ? 'కార్ట్ ఖాళీగా ఉంది. దుస్తులను ఎంచుకోండి.'
                : 'Your cart is empty. Select garments & services to start an order.'}
            </div>
          ) : (
            <div className="max-h-64 overflow-y-auto divide-y divide-slate-100 pr-1">
              {cart.map((item) => (
                <div key={item.lineKey} className="py-2.5 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-slate-900 truncate">
                      {pickLabel(item.garmentName, item.garmentNameTe, lang)}
                    </p>
                    <p className="text-[11px] text-slate-500 truncate">
                      {pickLabel(item.serviceName, item.serviceNameTe, lang)} · ₹{item.unitPrice}
                    </p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <div className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-1 py-0.5 text-xs font-bold">
                      <button
                        type="button"
                        onClick={() => handleCartQtyChange(item.lineKey, -1)}
                        className="p-0.5 text-slate-600"
                      >
                        <Minus className="w-3 h-3" />
                      </button>
                      <span className="w-4 text-center tabular-nums">{item.quantity}</span>
                      <button
                        type="button"
                        onClick={() => handleCartQtyChange(item.lineKey, 1)}
                        className="p-0.5 text-slate-600"
                      >
                        <Plus className="w-3 h-3" />
                      </button>
                    </div>
                    <span className="w-14 text-right text-xs font-extrabold tabular-nums">
                      ₹{item.unitPrice * item.quantity}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleCartQtyChange(item.lineKey, -item.quantity)}
                      className="text-slate-400 hover:text-rose-600"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Express + Delivery Date */}
          <div className="rounded-2xl border border-slate-200/80 bg-[#F8FAFC] p-3.5 space-y-3">
            <label className="flex items-center justify-between cursor-pointer">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-800">
                <Zap className="w-3.5 h-3.5 text-amber-500" />
                <span>{tr('Express Priority', lang)} (+₹{totals.totalPieces > 0 ? Math.ceil(totals.totalPieces / 10) * Number(storeInfo?.expressFee ?? 40) : Number(storeInfo?.expressFee ?? 40)}) <span className="text-[10px] font-semibold text-slate-500">(₹{storeInfo?.expressFee ?? 40}/10 pcs · 1/mobile/day)</span></span>
              </span>
              <input
                type="checkbox"
                checked={expressDelivery}
                onChange={(e) => handleExpressToggle(e.target.checked)}
                className="w-4 h-4 accent-amber-500 rounded"
              />
            </label>

            <div className="space-y-1">
              <label className="flex items-center gap-1 text-[11px] font-bold text-slate-600">
                <Calendar className="w-3.5 h-3.5 text-indigo-600" />
                <span>{tr('Preferred Delivery Date', lang)}</span>
              </label>
              <select
                value={deliveryDate}
                onChange={(e) => setDeliveryDate(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-800"
              >
                {deliverySlots.length > 0 ? (
                  deliverySlots.map((slot) => {
                    const disabled = expressDelivery ? slot.isExpressFull : slot.isFull;
                    return (
                      <option key={slot.date} value={slot.date} disabled={disabled}>
                        {slot.date}
                        {disabled
                          ? ' (Full)'
                          : slot.totalRemaining !== null
                            ? ` (${slot.totalRemaining} slots left)`
                            : ''}
                      </option>
                    );
                  })
                ) : (
                  <option value={deliveryDate}>{deliveryDate}</option>
                )}
              </select>
            </div>
          </div>

          {/* Totals */}
          <div className="rounded-2xl border border-slate-200/80 bg-white p-3.5 space-y-1.5 text-xs tabular-nums">
            <div className="flex justify-between text-slate-600">
              <span>{tr('Items Subtotal', lang)}</span>
              <span className="font-bold text-slate-900">₹{totals.subtotal}</span>
            </div>
            {totals.expressFee > 0 && (
              <div className="flex justify-between text-amber-700">
                <span>{tr('Express Priority', lang)}</span>
                <span className="font-bold">+₹{totals.expressFee}</span>
              </div>
            )}
            {totals.gstAmount > 0 && (
              <div className="flex justify-between text-slate-500">
                <span>GST ({storeInfo?.gstRate}%)</span>
                <span className="font-semibold">₹{totals.gstAmount}</span>
              </div>
            )}
            <div className="pt-1.5 border-t border-slate-100 flex justify-between text-sm font-extrabold text-slate-900">
              <span>{tr('Estimated Total', lang)}</span>
              <span>₹{totals.grandTotal}</span>
            </div>
          </div>

          {/* Customer Details */}
          <div className="space-y-2.5">
            <div className="relative">
              <User className="w-3.5 h-3.5 text-slate-400 left-3 top-1/2 -translate-y-1/2 absolute" />
              <input
                type="text"
                required
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                placeholder={lang === 'te' ? 'మీ పేరు' : 'Your Full Name'}
                className="w-full pl-8 pr-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-900"
              />
            </div>

            <div className="relative">
              <Phone className="w-3.5 h-3.5 text-slate-400 left-3 top-1/2 -translate-y-1/2 absolute" />
              <input
                type="tel"
                required
                value={customerPhone}
                onChange={(e) => setCustomerPhone(e.target.value)}
                placeholder={lang === 'te' ? '10-అంకెల మొబైల్ నంబర్' : '10-digit WhatsApp Mobile Number'}
                className="w-full pl-8 pr-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-900 tabular-nums"
              />
            </div>

            <input
              type="text"
              value={customerNotes}
              onChange={(e) => setCustomerNotes(e.target.value)}
              placeholder={lang === 'te' ? 'ప్రత్యేక సూచనలు (ఐచ్ఛికం)' : 'Pickup / stain notes (optional)'}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs text-slate-800"
            />
          </div>

          <button
            type="submit"
            disabled={submitting || cart.length === 0}
            className="w-full py-3 px-4 rounded-2xl bg-[#4F46E5] hover:bg-indigo-700 text-white text-xs font-extrabold inline-flex items-center justify-center gap-2 shadow-sm disabled:opacity-50"
          >
            {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
            <span>
              {submitting
                ? 'Placing Order...'
                : lang === 'te'
                  ? 'ఆర్డర్ నిర్ధారించండి'
                  : `Place Laundry Order · ₹${totals.grandTotal}`}
            </span>
          </button>
        </form>
      </main>

      {cart.length > 0 && (
        <div className="lg:hidden fixed bottom-0 inset-x-0 z-40 px-3 pt-2 pb-[max(0.75rem,env(safe-area-inset-bottom,0px))] bg-gradient-to-t from-white via-white/95 to-transparent">
          <button
            type="button"
            onClick={() => {
              document.getElementById('customer-order-cart')?.scrollIntoView({ behavior: 'smooth' });
            }}
            className="w-full py-3 px-4 rounded-2xl bg-[#4F46E5] hover:bg-indigo-700 text-white shadow-xl flex items-center justify-between text-xs font-extrabold tabular-nums"
          >
            <span>
              {totals.totalPieces} {lang === 'te' ? 'వస్త్రాలు' : 'pcs'} · ₹{totals.grandTotal}
            </span>
            <span>{lang === 'te' ? 'కార్ట్ చూడండి ↓' : 'View Cart & Checkout ↓'}</span>
          </button>
        </div>
      )}
    </div>
  );
};
