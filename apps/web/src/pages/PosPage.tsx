import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Search,
  ScanLine,
  Phone,
  User,
  Plus,
  Minus,
  Trash2,
  Zap,
  Calendar,
  FileText,
  Camera,
  CheckCircle2,
  Loader2,
  Sparkles,
  Droplets,
  Flame,
  Wind,
  Scissors,
  Footprints,
  ShoppingBag,
  ShieldCheck,
  Tag,
  X,
  MessageCircle,
} from 'lucide-react';
import { apiFetch } from '../lib/apiClient';
import { GarmentIcon } from '../components/GarmentIcon';
import { UpiQrCode } from '../components/UpiQrCode';

interface PosPageProps {
  tenant?: any;
  isActive?: boolean;
  onOrderCreated?: (order: any) => void;
  onOrderCreatedRedirect?: () => void;
}

interface CatalogRateEntry {
  id: string;
  categoryId: string;
  categoryName: string;
  garmentTypeId: string;
  garmentTypeName: string;
  defaultTurnaroundDays: number;
  serviceId: string;
  serviceName: string;
  basePrice: number;
  isVisibleInPos: boolean;
}

interface EnabledStoreService {
  id: string;
  name: string;
}

interface GarmentSeed {
  key: string;
  garmentName: string;
  categoryName: string;
  defaultTurnaroundDays: number;
}

interface GarmentOption extends GarmentSeed {
  ratesByService: Map<string, CatalogRateEntry>;
}

interface CartLineItem {
  lineKey: string;
  rateId: string;
  garmentKey: string;
  garmentName: string;
  categoryName: string;
  serviceName: string;
  unitPrice: number;
  quantity: number;
  note?: string;
  photoUrl?: string;
}

function getServiceIcon(serviceName: string) {
  const s = (serviceName || '').toLowerCase();
  if (s.includes('press') || s.includes('iron') || s.includes('steam')) return Flame;
  if (s.includes('wash') || s.includes('fold') || s.includes('starch') || s.includes('softener')) {
    return Droplets;
  }
  if (s.includes('roll') || s.includes('polish') || s.includes('bridal') || s.includes('care')) {
    return Sparkles;
  }
  if (s.includes('shoe')) return Footprints;
  if (s.includes('bag') || s.includes('curtain') || s.includes('carpet') || s.includes('toy')) {
    return ShoppingBag;
  }
  if (s.includes('stitch') || s.includes('alter')) return Scissors;
  if (s.includes('express')) return Zap;
  if (
    s.includes('sanitiz') ||
    s.includes('odor') ||
    s.includes('antiseptic') ||
    s.includes('stain')
  ) {
    return ShieldCheck;
  }
  if (s.includes('dry clean')) return Wind;
  return Tag;
}

function addDaysIsoDate(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

export const PosPage: React.FC<PosPageProps> = ({
  tenant,
  isActive: _isActive,
  onOrderCreated,
  onOrderCreatedRedirect,
}) => {
  const [backgroundSyncing, setBackgroundSyncing] = useState(true);
  const [rates, setRates] = useState<CatalogRateEntry[]>([]);
  const [enabledServices, setEnabledServices] = useState<EnabledStoreService[]>([]);
  const [catalogGarmentsSeed, setCatalogGarmentsSeed] = useState<GarmentSeed[]>([]);
  const [categories, setCategories] = useState<string[]>(['Popular']);
  const [selectedCategory, setSelectedCategory] = useState<string>('Popular');
  const [garmentSearch, setGarmentSearch] = useState('');
  const [serviceSearch, setServiceSearch] = useState('');

  // Garment selection & staged quantity (starts unselected with qty 0)
  const [selectedGarmentKey, setSelectedGarmentKey] = useState<string | null>(null);
  const [garmentStageQty, setGarmentStageQty] = useState<Record<string, number>>({});

  // Bill line items (added only once Garment + Service are selected)
  const [cart, setCart] = useState<CartLineItem[]>([]);

  // Note / Photo proof drawer
  const [showNoteDrawer, setShowNoteDrawer] = useState(false);
  const [itemNoteDraft, setItemNoteDraft] = useState('');
  const [itemPhotoDraft, setItemPhotoDraft] = useState('');

  // Customer & Billing fields
  const [customerPhone, setCustomerPhone] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [customerSuggestions, setCustomerSuggestions] = useState<
    Array<{ id: string; name: string; phone: string }>
  >([]);
  const [deliveryPreset, setDeliveryPreset] = useState<1 | 2 | 3 | null>(2);
  const [deliveryDate, setDeliveryDate] = useState<string>(() => addDaysIsoDate(2));
  const [expressDelivery, setExpressDelivery] = useState(false);
  const [advancePaidRaw, setAdvancePaidRaw] = useState<string>('');
  const [advanceMode, setAdvanceMode] = useState<'CASH' | 'UPI'>('CASH');

  // Checkout state
  const [submitting, setSubmitting] = useState(false);
  const [lastCreatedOrder, setLastCreatedOrder] = useState<any | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 3200);
  }, []);

  // Lazy / async background load after Counter Billing page mounts
  useEffect(() => {
    let isMounted = true;
    setBackgroundSyncing(true);

    const fetchCatalogLazy = async () => {
      try {
        const res = await apiFetch('/api/v1/store/catalog-hierarchy');
        if (!isMounted || !res) return;

        const catIdToName = new Map<string, string>(
          (Array.isArray(res.categories) ? res.categories : []).map((c: any) => [
            String(c?.id || ''),
            String(c?.name || '').trim(),
          ]),
        );

        const allRates: CatalogRateEntry[] = Array.isArray(res?.rates)
          ? res.rates
              .map((r: any) => ({
                id: String(r.id),
                categoryId: String(r.categoryId || ''),
                categoryName: String(
                  r.categoryName || catIdToName.get(String(r.categoryId || '')) || 'General',
                ).trim(),
                garmentTypeId: String(r.garmentTypeId || ''),
                garmentTypeName: String(r.garmentTypeName || '').trim(),
                defaultTurnaroundDays: Number(r.defaultTurnaroundDays ?? 2),
                serviceId: String(r.serviceId || ''),
                serviceName: String(r.serviceName || '').trim(),
                basePrice: Math.max(0, Number(r.basePrice ?? 0)),
                isVisibleInPos: r.isVisibleInPos !== false && r.isActive !== false,
              }))
              .filter((r: CatalogRateEntry) => Boolean(r.garmentTypeName && r.serviceName))
          : [];

        const visibleRates = allRates.filter((r) => r.isVisibleInPos);

        // Determine explicitly disabled service names from catalog hierarchy
        const disabledServiceKeys = new Set<string>();
        const explicitlyEnabledServiceKeys = new Set<string>();

        if (Array.isArray(res?.services)) {
          for (const svc of res.services) {
            const sName = String(svc?.name || svc?.serviceType || '').trim();
            if (!sName) continue;
            const key = sName.toLowerCase();
            if (svc?.isActive === false) {
              disabledServiceKeys.add(key);
            } else {
              explicitlyEnabledServiceKeys.add(key);
            }
          }
        }

        // If a service has at least one visible rate in POS and wasn't explicitly disabled, allow it
        for (const r of visibleRates) {
          const key = r.serviceName.toLowerCase();
          if (!disabledServiceKeys.has(key)) {
            explicitlyEnabledServiceKeys.add(key);
          }
        }

        const svcList: EnabledStoreService[] = [];
        const seenSvc = new Set<string>();

        if (Array.isArray(res?.services)) {
          for (const svc of res.services) {
            if (svc?.isActive === false) continue;
            const sName = String(svc?.name || svc?.serviceType || '').trim();
            if (!sName) continue;
            const key = sName.toLowerCase();
            if (!seenSvc.has(key)) {
              seenSvc.add(key);
              svcList.push({
                id: String(svc?.id || `svc-${svcList.length}`),
                name: sName,
              });
            }
          }
        }

        for (const r of visibleRates) {
          const key = r.serviceName.toLowerCase();
          if (disabledServiceKeys.has(key)) continue;
          if (!seenSvc.has(key)) {
            seenSvc.add(key);
            svcList.push({
              id: r.serviceId || `rate-svc-${svcList.length}`,
              name: r.serviceName,
            });
          }
        }

        // Show all garment categories and garment types by default
        const garmentSeedMap = new Map<string, GarmentSeed>();
        if (Array.isArray(res?.garmentTypes)) {
          for (const gt of res.garmentTypes) {
            if (gt?.isActive === false) continue;
            const gName = String(gt?.name || '').trim();
            if (!gName) continue;
            const cName =
              catIdToName.get(String(gt?.categoryId || '')) ||
              String(gt?.category?.name || 'General').trim();
            const key = `${cName.toLowerCase()}::${gName.toLowerCase()}`;
            if (!garmentSeedMap.has(key)) {
              garmentSeedMap.set(key, {
                key,
                garmentName: gName,
                categoryName: cName,
                defaultTurnaroundDays: Number(gt?.defaultTurnaroundDays ?? 2),
              });
            }
          }
        }

        for (const r of allRates) {
          const key = `${r.categoryName.toLowerCase()}::${r.garmentTypeName.toLowerCase()}`;
          if (!garmentSeedMap.has(key)) {
            garmentSeedMap.set(key, {
              key,
              garmentName: r.garmentTypeName,
              categoryName: r.categoryName,
              defaultTurnaroundDays: r.defaultTurnaroundDays || 2,
            });
          }
        }

        const apiCatNames: string[] = Array.isArray(res?.categories)
          ? res.categories
              .filter((c: any) => c?.isActive !== false)
              .map((c: any) => String(c?.name || '').trim())
              .filter(Boolean)
          : [];
        const derivedCatNames = Array.from(garmentSeedMap.values()).map((g) => g.categoryName);
        const uniqueCats = Array.from(new Set([...apiCatNames, ...derivedCatNames]));

        setRates(visibleRates.filter((r) => !disabledServiceKeys.has(r.serviceName.toLowerCase())));
        setEnabledServices(svcList);
        setCatalogGarmentsSeed(Array.from(garmentSeedMap.values()));
        setCategories(['Popular', ...uniqueCats]);
      } catch {
        if (!isMounted) return;
        setRates([]);
        setEnabledServices([]);
        setCatalogGarmentsSeed([]);
        setCategories(['Popular']);
      } finally {
        if (isMounted) setBackgroundSyncing(false);
      }
    };

    void fetchCatalogLazy();

    return () => {
      isMounted = false;
    };
  }, []);

  const rateLookup = useMemo(() => {
    const map = new Map<string, CatalogRateEntry>();
    for (const r of rates) {
      const gKey = `${r.categoryName.toLowerCase()}::${r.garmentTypeName.toLowerCase()}`;
      map.set(`${gKey}::${r.serviceName.toLowerCase()}`, r);
    }
    return map;
  }, [rates]);

  const garmentOptions = useMemo<GarmentOption[]>(() => {
    return catalogGarmentsSeed.map((seed) => {
      const ratesByService = new Map<string, CatalogRateEntry>();
      for (const r of rates) {
        const rKey = `${r.categoryName.toLowerCase()}::${r.garmentTypeName.toLowerCase()}`;
        if (rKey === seed.key) {
          ratesByService.set(r.serviceName.toLowerCase(), r);
        }
      }
      return {
        ...seed,
        ratesByService,
      };
    });
  }, [catalogGarmentsSeed, rates]);

  const filteredGarments = useMemo(() => {
    const q = garmentSearch.trim().toLowerCase();
    return garmentOptions.filter((g) => {
      const catOk =
        selectedCategory === 'Popular' ||
        g.categoryName.toLowerCase() === selectedCategory.toLowerCase();
      const searchOk =
        !q ||
        g.garmentName.toLowerCase().includes(q) ||
        g.categoryName.toLowerCase().includes(q);
      return catOk && searchOk;
    });
  }, [garmentOptions, selectedCategory, garmentSearch]);

  const selectedGarment = useMemo(
    () => garmentOptions.find((g) => g.key === selectedGarmentKey) || null,
    [garmentOptions, selectedGarmentKey],
  );

  // Only services enabled in Services & Pricing appear here
  const filteredEnabledServices = useMemo(() => {
    const q = serviceSearch.trim().toLowerCase();
    if (!q) return enabledServices;
    return enabledServices.filter((s) => s.name.toLowerCase().includes(q));
  }, [enabledServices, serviceSearch]);

  // Customer auto-lookup on mobile input
  useEffect(() => {
    const digits = customerPhone.replace(/\D/g, '');
    if (digits.length < 4) {
      setCustomerSuggestions([]);
      return;
    }
    let active = true;
    const timer = setTimeout(() => {
      apiFetch(`/api/v1/orders/customers/search?q=${encodeURIComponent(digits)}`)
        .then((res) => {
          if (!active) return;
          const list = Array.isArray(res) ? res : [];
          setCustomerSuggestions(list);
          const exact = list.find(
            (c: any) => String(c.phone || '').replace(/\D/g, '') === digits,
          );
          if (exact && !customerName.trim()) {
            setCustomerName(exact.name || '');
          }
        })
        .catch(() => {
          if (active) setCustomerSuggestions([]);
        });
    }, 220);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [customerPhone, customerName]);

  const syncCartQuantityForGarment = (garmentKey: string, nextQty: number) => {
    setCart((prev) => {
      if (nextQty <= 0) {
        return prev.filter((item) => item.garmentKey !== garmentKey);
      }
      return prev.map((item) =>
        item.garmentKey === garmentKey ? { ...item, quantity: nextQty } : item,
      );
    });
  };

  // Tapping a garment tile selects it and ONLY increments (+1)
  const handleTileTapIncrement = (garment: GarmentOption) => {
    const currentQty = garmentStageQty[garment.key] || 0;
    const nextQty = currentQty + 1;
    setSelectedGarmentKey(garment.key);
    setGarmentStageQty((prev) => ({ ...prev, [garment.key]: nextQty }));
    syncCartQuantityForGarment(garment.key, nextQty);
  };

  // Plus button selects garment and increments (+1)
  const handlePlusQty = (garment: GarmentOption) => {
    const currentQty = garmentStageQty[garment.key] || 0;
    const nextQty = currentQty + 1;
    setSelectedGarmentKey(garment.key);
    setGarmentStageQty((prev) => ({ ...prev, [garment.key]: nextQty }));
    syncCartQuantityForGarment(garment.key, nextQty);
  };

  // Minus button decrements down to 0
  const handleMinusQty = (garment: GarmentOption) => {
    const currentQty = garmentStageQty[garment.key] || 0;
    const nextQty = Math.max(0, currentQty - 1);
    setSelectedGarmentKey(garment.key);
    setGarmentStageQty((prev) => ({ ...prev, [garment.key]: nextQty }));
    syncCartQuantityForGarment(garment.key, nextQty);
  };

  // Toggle enabled service for selected garment -> adds/removes item in bill
  const handleToggleService = (svc: EnabledStoreService) => {
    if (!selectedGarment) {
      showToast('Please select a garment first.');
      return;
    }

    const mappedRate = rateLookup.get(
      `${selectedGarment.key}::${svc.name.toLowerCase()}`,
    );

    if (!mappedRate) {
      showToast(`${svc.name} is not mapped for ${selectedGarment.garmentName}.`);
      return;
    }

    const lineKey = `${selectedGarment.key}::${svc.name.toLowerCase()}`;
    const stagedQty = garmentStageQty[selectedGarment.key] || 0;
    const effectiveQty = stagedQty > 0 ? stagedQty : 1;

    if (stagedQty === 0) {
      setGarmentStageQty((prev) => ({ ...prev, [selectedGarment.key]: 1 }));
    }

    setCart((prev) => {
      const alreadyInBill = prev.some((item) => item.lineKey === lineKey);
      if (alreadyInBill) {
        return prev.filter((item) => item.lineKey !== lineKey);
      }
      return [
        ...prev,
        {
          lineKey,
          rateId: mappedRate.id,
          garmentKey: selectedGarment.key,
          garmentName: selectedGarment.garmentName,
          categoryName: selectedGarment.categoryName,
          serviceName: svc.name,
          unitPrice: mappedRate.basePrice,
          quantity: effectiveQty,
          ...(itemNoteDraft.trim() ? { note: itemNoteDraft.trim() } : {}),
          ...(itemPhotoDraft.trim() ? { photoUrl: itemPhotoDraft.trim() } : {}),
        },
      ];
    });
  };

  const handleCartItemQtyDelta = (lineKey: string, delta: number) => {
    setCart((prev) => {
      const next: CartLineItem[] = [];
      for (const item of prev) {
        if (item.lineKey !== lineKey) {
          next.push(item);
          continue;
        }
        const updatedQty = Math.max(0, item.quantity + delta);
        setGarmentStageQty((qPrev) => ({
          ...qPrev,
          [item.garmentKey]: updatedQty,
        }));
        if (updatedQty > 0) {
          next.push({ ...item, quantity: updatedQty });
        }
      }
      return next;
    });
  };

  const handleRemoveCartItem = (lineKey: string) => {
    setCart((prev) => prev.filter((item) => item.lineKey !== lineKey));
  };

  const applyNoteToLastItem = () => {
    const cleanNote = itemNoteDraft.trim();
    const cleanPhoto = itemPhotoDraft.trim();
    if (!cleanNote && !cleanPhoto) {
      setShowNoteDrawer(false);
      return;
    }
    setCart((prev) => {
      if (prev.length === 0) return prev;
      const updated = [...prev];
      const lastIdx = updated.length - 1;
      updated[lastIdx] = {
        ...updated[lastIdx],
        ...(cleanNote ? { note: cleanNote } : {}),
        ...(cleanPhoto ? { photoUrl: cleanPhoto } : {}),
      };
      return updated;
    });
    setShowNoteDrawer(false);
    showToast('Note / photo attached to last bill item.');
  };

  const expressFeeUnit = Math.max(0, Number(tenant?.expressFee ?? 40));
  const gstEnabled = Boolean(tenant?.gstEnabled);
  const gstRate = Math.max(0, Number(tenant?.gstRate ?? 18));
  const gstInclusive =
    tenant?.gstInclusive !== undefined ? Boolean(tenant.gstInclusive) : true;

  const totals = useMemo(() => {
    let totalPieces = 0;
    let itemsSubtotal = 0;

    for (const item of cart) {
      if (item.quantity <= 0) continue;
      totalPieces += item.quantity;
      itemsSubtotal += item.unitPrice * item.quantity;
    }

    const appliedExpressFee = expressDelivery && cart.length > 0 ? expressFeeUnit : 0;
    const preTax = itemsSubtotal + appliedExpressFee;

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

    const advancePaid = Math.min(grandTotal, Math.max(0, Number(advancePaidRaw) || 0));
    const balanceDue = Math.max(0, Number((grandTotal - advancePaid).toFixed(2)));

    return {
      totalPieces,
      itemsSubtotal,
      appliedExpressFee,
      gstAmount,
      grandTotal,
      advancePaid,
      balanceDue,
    };
  }, [
    cart,
    expressDelivery,
    expressFeeUnit,
    gstEnabled,
    gstRate,
    gstInclusive,
    advancePaidRaw,
  ]);

  const handleDeliveryPreset = (days: 1 | 2 | 3) => {
    setDeliveryPreset(days);
    setDeliveryDate(addDaysIsoDate(days));
  };

  const handleCheckout = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;

    const cleanPhone = customerPhone.replace(/\D/g, '');
    const cleanName = customerName.trim();
    const validItems = cart.filter((item) => item.quantity > 0);

    if (cleanPhone.length < 10) {
      alert('Please enter a valid 10-digit customer mobile number.');
      return;
    }
    if (!cleanName) {
      alert('Please enter customer name.');
      return;
    }
    if (validItems.length === 0) {
      alert('Select a garment and at least one service to add items to the bill.');
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        customerPhone: cleanPhone.slice(-10),
        customerName: cleanName,
        expectedDeliveryAt: deliveryDate
          ? new Date(`${deliveryDate}T18:00:00`).toISOString()
          : undefined,
        advancePaid: totals.advancePaid,
        advanceMode,
        expressDelivery,
        expressFee: totals.appliedExpressFee,
        items: validItems.map((item) => ({
          serviceId: item.rateId,
          quantity: item.quantity,
          unitPrice: item.unitPrice,
          itemNotes: [
            `${item.garmentName} · ${item.serviceName}`,
            item.note ? item.note : '',
          ]
            .filter(Boolean)
            .join(' — '),
          ...(item.photoUrl ? { damagePhotoUrl: item.photoUrl } : {}),
        })),
      };

      const created = await apiFetch('/api/v1/orders', {
        method: 'POST',
        body: JSON.stringify(payload),
      });

      setLastCreatedOrder(created);
      setCart([]);
      setSelectedGarmentKey(null);
      setGarmentStageQty({});
      setCustomerPhone('');
      setCustomerName('');
      setCustomerSuggestions([]);
      setAdvancePaidRaw('');
      setExpressDelivery(false);
      setItemNoteDraft('');
      setItemPhotoDraft('');
      showToast(`Order ${created?.orderNumber || ''} created!`);
      onOrderCreated?.(created);
      onOrderCreatedRedirect?.();
    } catch (err: any) {
      alert(err?.message || 'Could not create order. Please check mapped rates and try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-7 py-6 space-y-5">
      {toastMsg && (
        <div
          role="status"
          className="fixed bottom-5 right-5 z-50 bg-slate-900 text-white text-xs font-semibold px-4 py-3 rounded-2xl shadow-xl flex items-center gap-2"
        >
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{toastMsg}</span>
        </div>
      )}

      {/* Header */}
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <h1 className="text-2xl sm:text-[28px] font-extrabold text-slate-900 tracking-tight">
            Counter Billing
          </h1>
          {backgroundSyncing && (
            <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-400">
              <Loader2 className="w-3 h-3 animate-spin" />
              <span>Syncing rates...</span>
            </span>
          )}
        </div>

        {lastCreatedOrder && (
          <div className="flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold">
            <MessageCircle className="w-3.5 h-3.5 text-emerald-600" />
            <span>Last Bill: {lastCreatedOrder.orderNumber}</span>
            {lastCreatedOrder.publicToken && (
              <a
                href={`/track/${lastCreatedOrder.publicToken}`}
                target="_blank"
                rel="noreferrer"
                className="underline text-[#4F46E5] ml-1"
              >
                Open Slip
              </a>
            )}
          </div>
        )}
      </div>

      {/* Main Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column: Garments (Top) + Enabled Services (Bottom) */}
        <div className="lg:col-span-8 space-y-6">
          {/* Garments Section */}
          <section aria-label="Garments" className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-extrabold text-slate-900">Garments</h2>
              <span className="text-xs text-slate-500">
                Selected:{' '}
                <strong className="text-slate-900">
                  {selectedGarment ? selectedGarment.garmentName : 'None'}
                </strong>
              </span>
            </div>

            <div className="bg-white border border-slate-200/80 rounded-3xl p-4 sm:p-5 shadow-2xs space-y-4">
              {/* Search & Filter Reset */}
              <div className="flex items-center gap-2.5">
                <div className="relative flex-1">
                  <Search className="w-4 h-4 text-slate-400 left-3.5 top-1/2 -translate-y-1/2 absolute pointer-events-none" />
                  <input
                    type="text"
                    value={garmentSearch}
                    onChange={(e) => setGarmentSearch(e.target.value)}
                    placeholder="Search all garments..."
                    className="w-full pl-10 pr-8 py-2.5 rounded-2xl border border-slate-200 bg-white text-xs sm:text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500/25 focus:border-indigo-500"
                  />
                  {garmentSearch && (
                    <button
                      type="button"
                      onClick={() => setGarmentSearch('')}
                      aria-label="Clear garment search"
                      className="p-1 text-slate-400 hover:text-slate-600 right-2.5 top-1/2 -translate-y-1/2 absolute"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setGarmentSearch('');
                    setSelectedCategory('Popular');
                  }}
                  title="Reset garment filters"
                  aria-label="Reset garment filters"
                  className="p-2.5 rounded-2xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 shrink-0"
                >
                  <ScanLine className="w-4 h-4" />
                </button>
              </div>

              {/* All Garment Categories */}
              <div className="flex flex-wrap items-center gap-2">
                {categories.map((cat) => {
                  const active = selectedCategory === cat;
                  return (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setSelectedCategory(cat)}
                      className={`px-3.5 py-1.5 rounded-full text-xs font-semibold border transition ${
                        active
                          ? 'bg-[#4F46E5] text-white border-[#4F46E5]'
                          : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      {cat === 'Popular' ? '★ Popular' : cat}
                    </button>
                  );
                })}
              </div>

              {/* All Garment Types */}
              {filteredGarments.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-200 p-8 text-center text-xs text-slate-400">
                  {backgroundSyncing
                    ? 'Loading garment catalog...'
                    : 'No garment types found for this filter.'}
                </div>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
                  {filteredGarments.map((g) => {
                    const isSelected = selectedGarmentKey === g.key;
                    const qty = garmentStageQty[g.key] || 0;

                    return (
                      <div
                        key={g.key}
                        role="button"
                        tabIndex={0}
                        aria-pressed={isSelected}
                        aria-label={`Select ${g.garmentName}`}
                        onClick={() => handleTileTapIncrement(g)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            handleTileTapIncrement(g);
                          }
                        }}
                        className={`rounded-2xl border p-3 flex flex-col items-center justify-between gap-2.5 cursor-pointer transition select-none ${
                          isSelected
                            ? 'border-[#4F46E5] bg-indigo-50/30 ring-2 ring-indigo-500/20'
                            : 'border-slate-200/90 bg-white hover:border-slate-300'
                        }`}
                      >
                        <div className="w-full h-32 rounded-2xl bg-[#F4F6FA] flex items-center justify-center overflow-hidden">
                          <GarmentIcon
                            garmentName={g.garmentName}
                            categoryName={g.categoryName}
                            size="xl"
                            className="w-full h-full border-0 bg-transparent rounded-2xl"
                          />
                        </div>

                        <p className="text-xs sm:text-sm font-extrabold text-slate-900 text-center line-clamp-1">
                          {g.garmentName}
                        </p>

                        {qty === 0 ? (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handlePlusQty(g);
                            }}
                            className="w-full py-2 px-4 rounded-full border border-slate-200 bg-white hover:bg-slate-50 text-slate-900 text-xs font-bold inline-flex items-center justify-center gap-1.5 transition"
                          >
                            <Plus className="w-3.5 h-3.5 text-slate-700" />
                            <span>Add</span>
                          </button>
                        ) : (
                          <div
                            onClick={(e) => e.stopPropagation()}
                            className="w-full py-2 px-3.5 rounded-full bg-[#4F46E5] text-white flex items-center justify-between text-xs font-bold tabular-nums"
                          >
                            <button
                              type="button"
                              onClick={() => handleMinusQty(g)}
                              aria-label={`Decrease ${g.garmentName}`}
                              className="p-0.5 hover:opacity-80"
                            >
                              <Minus className="w-3.5 h-3.5" />
                            </button>
                            <span data-testid={`garment-qty-${g.garmentName}`}>{qty}</span>
                            <button
                              type="button"
                              onClick={() => handlePlusQty(g)}
                              aria-label={`Increase ${g.garmentName}`}
                              className="p-0.5 hover:opacity-80"
                            >
                              <Plus className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </section>

          {/* Services Section (Strictly enabled services only; mapped rate shown when garment selected) */}
          <section aria-label="Services" className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-extrabold text-slate-900">Services</h2>
              <span className="text-xs text-slate-500">
                {selectedGarment ? (
                  <>
                    Enabled services for{' '}
                    <strong className="text-slate-800">{selectedGarment.garmentName}</strong>
                  </>
                ) : (
                  'Select a garment to see mapped service rates'
                )}
              </span>
            </div>

            <div className="bg-white border border-slate-200/80 rounded-3xl p-4 sm:p-5 shadow-2xs space-y-3.5">
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 left-3.5 top-1/2 -translate-y-1/2 absolute pointer-events-none" />
                <input
                  type="text"
                  value={serviceSearch}
                  onChange={(e) => setServiceSearch(e.target.value)}
                  placeholder="Search enabled services..."
                  className="w-full pl-10 pr-4 py-2.5 rounded-2xl border border-slate-200 bg-white text-xs sm:text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500/25 focus:border-indigo-500"
                />
              </div>

              {filteredEnabledServices.length === 0 ? (
                <p className="text-xs text-slate-400 py-2">
                  {backgroundSyncing
                    ? 'Loading enabled services...'
                    : 'No services are currently enabled for this store.'}
                </p>
              ) : (
                <div className="flex flex-wrap items-center gap-2.5">
                  {filteredEnabledServices.map((svc) => {
                    const Icon = getServiceIcon(svc.name);
                    const mappedRate = selectedGarment
                      ? rateLookup.get(`${selectedGarment.key}::${svc.name.toLowerCase()}`)
                      : undefined;
                    const isUnmappedForSelected = Boolean(selectedGarment && !mappedRate);
                    const lineKey = selectedGarment
                      ? `${selectedGarment.key}::${svc.name.toLowerCase()}`
                      : '';
                    const isSelectedInBill = Boolean(
                      lineKey && cart.some((c) => c.lineKey === lineKey),
                    );

                    return (
                      <button
                        key={svc.id}
                        type="button"
                        disabled={isUnmappedForSelected}
                        onClick={() => handleToggleService(svc)}
                        className={`px-3.5 py-2 rounded-xl border text-xs font-bold inline-flex items-center gap-2 transition tabular-nums ${
                          isUnmappedForSelected
                            ? 'bg-slate-50 text-slate-300 border-slate-100 cursor-not-allowed'
                            : isSelectedInBill
                              ? 'bg-[#EEF2FF] text-[#4338CA] border-[#4F46E5] ring-1 ring-[#4F46E5]/30'
                              : 'bg-white text-slate-800 border-slate-200 hover:bg-slate-50'
                        }`}
                      >
                        <Icon
                          className={`w-3.5 h-3.5 ${
                            isUnmappedForSelected
                              ? 'text-slate-300'
                              : isSelectedInBill
                                ? 'text-[#4F46E5]'
                                : 'text-slate-400'
                          }`}
                        />
                        <span>{svc.name}</span>
                        {mappedRate && (
                          <span
                            className={`px-1.5 py-0.5 rounded-md text-[11px] ${
                              isSelectedInBill
                                ? 'bg-[#4F46E5] text-white'
                                : 'bg-slate-100 text-slate-700'
                            }`}
                          >
                            ₹{mappedRate.basePrice}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </section>
        </div>

        {/* Right Column: Customer Bill */}
        <div className="lg:col-span-4 space-y-3 lg:sticky lg:top-20">
          <h2 className="text-base font-extrabold text-slate-900">Customer Bill</h2>

          <form
            onSubmit={handleCheckout}
            className="bg-white border border-slate-200/80 rounded-3xl p-5 shadow-2xs space-y-4"
          >
            {/* Mobile & Customer Name */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 relative">
              <div className="space-y-1">
                <label className="block text-[11px] font-bold text-slate-800">
                  Customer Mobile
                </label>
                <div className="relative">
                  <Phone className="w-3.5 h-3.5 text-slate-400 left-3 top-1/2 -translate-y-1/2 absolute" />
                  <input
                    type="tel"
                    inputMode="numeric"
                    maxLength={10}
                    required
                    value={customerPhone}
                    onChange={(e) =>
                      setCustomerPhone(e.target.value.replace(/\D/g, '').slice(0, 10))
                    }
                    placeholder="10-digit mobile"
                    className="w-full pl-8 pr-2.5 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-900 tabular-nums focus:outline-none focus:ring-2 focus:ring-indigo-500/25 focus:border-indigo-500"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="block text-[11px] font-bold text-slate-800">
                  Customer Name
                </label>
                <div className="relative">
                  <User className="w-3.5 h-3.5 text-slate-400 left-3 top-1/2 -translate-y-1/2 absolute" />
                  <input
                    type="text"
                    required
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder="Customer name"
                    className="w-full pl-8 pr-2.5 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500/25 focus:border-indigo-500"
                  />
                </div>
              </div>

              {customerSuggestions.length > 0 && !customerName && (
                <div className="col-span-full rounded-xl border border-slate-200 bg-slate-50 p-1.5 space-y-1">
                  {customerSuggestions.slice(0, 3).map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => {
                        setCustomerPhone(String(c.phone || '').slice(-10));
                        setCustomerName(c.name || '');
                        setCustomerSuggestions([]);
                      }}
                      className="w-full px-2.5 py-1.5 rounded-lg bg-white hover:bg-indigo-50 text-left text-xs flex items-center justify-between"
                    >
                      <span className="font-bold text-slate-800">{c.name}</span>
                      <span className="text-slate-500 tabular-nums">{c.phone}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Added Items */}
            <div className="space-y-2 pt-1 border-t border-slate-100">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold text-slate-700">Added Items</span>
                {cart.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setCart([])}
                    className="text-[11px] font-semibold text-rose-600 hover:underline"
                  >
                    Clear All
                  </button>
                )}
              </div>

              {cart.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-200 py-5 px-3 text-center text-xs text-slate-400">
                  Select a garment and a service to add items to the bill.
                </div>
              ) : (
                <div className="divide-y divide-slate-100 max-h-56 overflow-y-auto">
                  {cart.map((item) => (
                    <div
                      key={item.lineKey}
                      className="py-2.5 flex items-center justify-between gap-2 tabular-nums"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-extrabold text-slate-900 truncate">
                          {item.garmentName} ({item.serviceName})
                        </p>
                        <p className="text-[11px] text-slate-500">
                          {item.quantity} pc · ₹{item.unitPrice}
                        </p>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <div className="inline-flex items-center rounded-xl border border-slate-200 bg-white text-xs font-bold">
                          <button
                            type="button"
                            onClick={() => handleCartItemQtyDelta(item.lineKey, -1)}
                            aria-label={`Decrease bill item ${item.garmentName}`}
                            className="px-2 py-1 text-slate-600 hover:text-slate-900"
                          >
                            −
                          </button>
                          <span className="px-1.5 text-slate-900">{item.quantity}</span>
                          <button
                            type="button"
                            onClick={() => handleCartItemQtyDelta(item.lineKey, 1)}
                            aria-label={`Increase bill item ${item.garmentName}`}
                            className="px-2 py-1 text-slate-600 hover:text-slate-900"
                          >
                            +
                          </button>
                        </div>

                        <span className="text-xs font-extrabold text-slate-900 w-14 text-right">
                          ₹{item.unitPrice * item.quantity}
                        </span>

                        <button
                          type="button"
                          onClick={() => handleRemoveCartItem(item.lineKey)}
                          className="p-1 text-slate-400 hover:text-rose-600"
                          aria-label={`Remove ${item.garmentName} (${item.serviceName})`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* + Add Note / Photo Proof */}
            <div className="space-y-2">
              <button
                type="button"
                onClick={() => setShowNoteDrawer((v) => !v)}
                className="w-full py-2.5 px-3.5 rounded-2xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700 flex items-center justify-between"
              >
                <span className="inline-flex items-center gap-1.5">
                  <FileText className="w-3.5 h-3.5 text-slate-400" />
                  <span>+ Add Note / Photo Proof</span>
                </span>
                <span className="text-slate-400">{showNoteDrawer ? '▲' : '▼'}</span>
              </button>

              {showNoteDrawer && (
                <div className="rounded-2xl border border-slate-200 bg-[#F8FAFC] p-3 space-y-2">
                  <input
                    type="text"
                    value={itemNoteDraft}
                    onChange={(e) => setItemNoteDraft(e.target.value)}
                    placeholder="Stain note, missing button, starch preference..."
                    className="w-full px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-xs text-slate-800"
                  />
                  <div className="flex items-center gap-2">
                    <div className="relative flex-1">
                      <Camera className="w-3.5 h-3.5 text-slate-400 left-2.5 top-1/2 -translate-y-1/2 absolute" />
                      <input
                        type="url"
                        value={itemPhotoDraft}
                        onChange={(e) => setItemPhotoDraft(e.target.value)}
                        placeholder="Photo URL (optional)"
                        className="w-full pl-8 pr-2.5 py-1.5 rounded-xl border border-slate-200 bg-white text-xs text-slate-800"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={applyNoteToLastItem}
                      className="px-3 py-1.5 rounded-xl bg-slate-900 text-white text-xs font-bold"
                    >
                      Attach
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Delivery Date */}
            <div className="space-y-1.5">
              <label className="block text-[11px] font-bold text-slate-800">
                Delivery Date
              </label>
              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    { days: 1, label: 'Tomorrow' },
                    { days: 2, label: '+2 Days' },
                    { days: 3, label: '+3 Days' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.days}
                    type="button"
                    onClick={() => handleDeliveryPreset(opt.days)}
                    className={`px-3 py-1.5 rounded-full text-[11px] font-bold border transition ${
                      deliveryPreset === opt.days
                        ? 'bg-[#4F46E5] text-white border-[#4F46E5]'
                        : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}

                <div className="relative flex-1 min-w-[125px]">
                  <Calendar className="w-3.5 h-3.5 text-slate-400 right-2.5 top-1/2 -translate-y-1/2 absolute pointer-events-none" />
                  <input
                    type="date"
                    value={deliveryDate}
                    onChange={(e) => {
                      setDeliveryPreset(null);
                      setDeliveryDate(e.target.value);
                    }}
                    className="w-full px-2.5 py-1.5 rounded-xl border border-slate-200 bg-white text-[11px] font-bold text-slate-800 tabular-nums"
                  />
                </div>
              </div>
            </div>

            {/* Express Priority Toggle */}
            <div className="rounded-2xl border border-slate-200/90 bg-[#F8FAFC] px-3.5 py-2.5 flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-slate-800">
                <Zap className="w-3.5 h-3.5 text-amber-500" />
                <span>Express Priority (+₹{expressFeeUnit})</span>
              </span>
              <button
                type="button"
                role="switch"
                aria-checked={expressDelivery}
                onClick={() => setExpressDelivery((v) => !v)}
                className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors ${
                  expressDelivery ? 'bg-[#4F46E5]' : 'bg-slate-300'
                }`}
              >
                <span
                  className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-xs transition ${
                    expressDelivery ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>

            {/* Advance Paid */}
            <div className="space-y-1.5">
              <label className="block text-[11px] font-bold text-slate-800">
                Advance Paid
              </label>
              <div className="flex items-center gap-2">
                <div className="relative flex-1">
                  <span className="text-xs font-bold text-slate-400 left-3 top-1/2 -translate-y-1/2 absolute">
                    ₹
                  </span>
                  <input
                    type="number"
                    min={0}
                    max={totals.grandTotal || undefined}
                    placeholder="0"
                    value={advancePaidRaw === '0' ? '' : advancePaidRaw}
                    onChange={(e) =>
                      setAdvancePaidRaw(e.target.value.replace(/^0+(?=\d)/, ''))
                    }
                    className="w-full pl-7 pr-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-900 tabular-nums"
                  />
                </div>

                <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1 text-[11px] font-extrabold">
                  {(['CASH', 'UPI'] as const).map((mode) => (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => setAdvanceMode(mode)}
                      className={`px-3 py-1 rounded-lg transition ${
                        advanceMode === mode
                          ? 'bg-[#4F46E5] text-white'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {mode}
                    </button>
                  ))}
                </div>
              </div>

              {advanceMode === 'UPI' && totals.advancePaid > 0 && (
                <UpiQrCode
                  upiId={tenant?.upiId}
                  payeeName={tenant?.name || 'VastraDesk Store'}
                  amount={totals.advancePaid}
                  orderNumber="ADVANCE"
                  compact
                />
              )}
            </div>

            {/* Totals Summary Box */}
            <div className="rounded-2xl border border-slate-200/80 bg-[#F8FAFC] p-4 space-y-2 text-xs tabular-nums">
              <div className="flex items-center justify-between text-slate-600">
                <span>Total Garments</span>
                <span className="font-bold text-slate-900">{totals.totalPieces} pcs</span>
              </div>
              <div className="flex items-center justify-between text-slate-600">
                <span>Subtotal</span>
                <span className="font-bold text-slate-900">₹{totals.itemsSubtotal}</span>
              </div>
              {totals.appliedExpressFee > 0 && (
                <div className="flex items-center justify-between text-amber-700">
                  <span>Express Priority</span>
                  <span className="font-bold">+₹{totals.appliedExpressFee}</span>
                </div>
              )}
              {gstEnabled && totals.gstAmount > 0 && (
                <div className="flex items-center justify-between text-slate-500">
                  <span>
                    GST ({gstRate}% {gstInclusive ? 'Incl.' : 'Excl.'})
                  </span>
                  <span className="font-semibold">₹{totals.gstAmount}</span>
                </div>
              )}
              <div className="pt-2 border-t border-slate-200/80 flex items-center justify-between text-sm font-extrabold text-slate-900">
                <span>Grand Total</span>
                <span>₹{totals.grandTotal}</span>
              </div>
              {totals.advancePaid > 0 && (
                <div className="flex items-center justify-between text-[11px] font-bold text-emerald-700">
                  <span>Balance Due at Pickup</span>
                  <span>₹{totals.balanceDue}</span>
                </div>
              )}
            </div>

            {/* Submit Button */}
            <button
              type="submit"
              disabled={submitting || cart.length === 0}
              className="w-full py-3.5 px-4 rounded-2xl bg-[#4F46E5] hover:bg-indigo-700 text-white text-xs sm:text-sm font-extrabold inline-flex items-center justify-center gap-2 shadow-sm transition disabled:opacity-50"
            >
              {submitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Creating Bill...</span>
                </>
              ) : (
                <span>Create Bill &amp; Send Receipt</span>
              )}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};