import React, { useEffect, useMemo, useState } from 'react';
import {
  Search,
  Plus,
  Save,
  RotateCcw,
  X,
  CheckCircle2,
  Loader2,
  Sparkles,
  Droplets,
  Flame,
  Wind,
  Scissors,
  Footprints,
  ShoppingBag,
  Zap,
  ShieldCheck,
  Tag,
} from 'lucide-react';
import { apiFetch } from '../lib/apiClient';
import { GarmentIcon } from '../components/GarmentIcon';

interface ServicesPricingPageProps {
  tenant?: any;
  onTenantUpdated?: (updated: any) => void;
}

interface PriceMappingRow {
  id: string;
  categoryName: string;
  garmentName: string;
  serviceName: string;
  basePrice: number;
  isActive: boolean;
}

interface StoreServiceItem {
  id: string;
  name: string;
  isActive: boolean;
}

interface ModalServiceRow {
  serviceName: string;
  checked: boolean;
  price: string;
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

export const ServicesPricingPage: React.FC<ServicesPricingPageProps> = ({
  tenant,
  onTenantUpdated,
}) => {
  const [categories, setCategories] = useState<string[]>(['All']);
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [showOnlyActiveRows, setShowOnlyActiveRows] = useState(true);

  const [storeServices, setStoreServices] = useState<StoreServiceItem[]>([]);
  const [newServiceName, setNewServiceName] = useState('');
  const [addingService, setAddingService] = useState(false);
  const [savingServices, setSavingServices] = useState(false);

  const [rows, setRows] = useState<PriceMappingRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [savingRates, setSavingRates] = useState(false);
  const [savingRules, setSavingRules] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  // Billing Rules
  const [expressFee, setExpressFee] = useState<string>(() =>
    String(tenant?.expressFee ?? 0),
  );
  const [gstEnabled, setGstEnabled] = useState<boolean>(() =>
    Boolean(tenant?.gstEnabled),
  );
  const [gstRate, setGstRate] = useState<string>(() =>
    String(tenant?.gstRate ?? 18),
  );
  const [gstInclusive, setGstInclusive] = useState<boolean>(() =>
    tenant?.gstInclusive !== undefined ? Boolean(tenant.gstInclusive) : true,
  );

  // Add Garment Rates Modal State
  const [modalOpen, setModalOpen] = useState(false);
  const [modalCategory, setModalCategory] = useState<string>('');
  const [modalGarmentName, setModalGarmentName] = useState('');
  const [modalActiveInPos, setModalActiveInPos] = useState(true);
  const [modalServiceRows, setModalServiceRows] = useState<ModalServiceRow[]>([]);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 3200);
  };

  useEffect(() => {
    let active = true;
    setLoading(true);

    apiFetch('/api/v1/store/catalog-hierarchy')
      .then((res) => {
        if (!active || !res) return;

        const apiCats: string[] = Array.isArray(res.categories)
          ? res.categories
              .map((c: any) => String(c?.name || '').trim())
              .filter(Boolean)
          : [];

        const apiServices: Array<{ id: string; name: string }> = Array.isArray(res.services)
          ? res.services
              .map((s: any, idx: number) => ({
                id: String(s?.id || `svc-${idx}`),
                name: String(s?.name || '').trim(),
              }))
              .filter((s) => Boolean(s.name))
          : [];

        const apiRates: PriceMappingRow[] = Array.isArray(res.rates)
          ? res.rates.map((r: any, i: number) => ({
              id: String(r?.id || `rate-${i}`),
              categoryName: String(r?.categoryName || '').trim(),
              garmentName: String(r?.garmentTypeName || r?.garmentName || '').trim(),
              serviceName: String(r?.serviceName || '').trim(),
              basePrice: Number(r?.basePrice) || 0,
              isActive:
                r?.isVisibleInPos !== undefined
                  ? Boolean(r.isVisibleInPos)
                  : r?.isActive !== false,
            }))
          : [];

        const derivedCats = Array.from(
          new Set([
            ...apiCats,
            ...apiRates.map((r) => r.categoryName).filter(Boolean),
          ]),
        );

        const derivedServicesMap = new Map<string, StoreServiceItem>();
        apiServices.forEach((s) => {
          const matchingRates = apiRates.filter(
            (r) => r.serviceName.toLowerCase() === s.name.toLowerCase(),
          );
          const isServiceActive =
            matchingRates.length > 0 ? matchingRates.some((r) => r.isActive) : true;
          derivedServicesMap.set(s.name.toLowerCase(), {
            id: s.id,
            name: s.name,
            isActive: isServiceActive,
          });
        });

        apiRates.forEach((r) => {
          if (!r.serviceName) return;
          const key = r.serviceName.toLowerCase();
          if (!derivedServicesMap.has(key)) {
            const matchingRates = apiRates.filter(
              (x) => x.serviceName.toLowerCase() === key,
            );
            derivedServicesMap.set(key, {
              id: `derived-${derivedServicesMap.size}`,
              name: r.serviceName,
              isActive: matchingRates.some((x) => x.isActive),
            });
          }
        });

        setCategories(['All', ...derivedCats]);
        setStoreServices(Array.from(derivedServicesMap.values()));
        setRows(apiRates);
        if (derivedCats.length > 0) {
          setModalCategory(derivedCats[0]);
        }
      })
      .catch(() => {
        if (!active) return;
        setCategories(['All']);
        setStoreServices([]);
        setRows([]);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const categoryChoices = useMemo(
    () => categories.filter((c) => c !== 'All'),
    [categories],
  );

  const garmentSuggestions = useMemo(() => {
    const seen = new Set<string>();
    const list: string[] = [];
    rows.forEach((r) => {
      if (
        r.garmentName &&
        (!modalCategory || r.categoryName.toLowerCase() === modalCategory.toLowerCase())
      ) {
        const key = r.garmentName.toLowerCase();
        if (!seen.has(key)) {
          seen.add(key);
          list.push(r.garmentName);
        }
      }
    });
    return list;
  }, [rows, modalCategory]);

  const activeServiceNames = useMemo(
    () => new Set(storeServices.filter((s) => s.isActive).map((s) => s.name.toLowerCase())),
    [storeServices],
  );

  const filteredRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return rows.filter((row) => {
      const serviceEnabled = activeServiceNames.has(row.serviceName.toLowerCase());
      const effectivelyActive = row.isActive && serviceEnabled;
      if (showOnlyActiveRows && !effectivelyActive) return false;

      const catMatch =
        selectedCategory === 'All' ||
        row.categoryName.toLowerCase() === selectedCategory.toLowerCase();
      const qMatch =
        !q ||
        row.garmentName.toLowerCase().includes(q) ||
        row.serviceName.toLowerCase().includes(q) ||
        row.categoryName.toLowerCase().includes(q);
      return catMatch && qMatch;
    });
  }, [rows, selectedCategory, searchQuery, showOnlyActiveRows, activeServiceNames]);

  const persistRatesSnapshot = async (
    nextRows: PriceMappingRow[],
    nextActiveServices: Set<string>,
  ) => {
    await apiFetch('/api/v1/store/rates/bulk', {
      method: 'POST',
      body: JSON.stringify({
        rates: nextRows.map((r) => ({
          categoryName: r.categoryName,
          garmentTypeName: r.garmentName,
          serviceName: r.serviceName,
          basePrice: r.basePrice,
          isVisibleInPos:
            r.isActive && nextActiveServices.has(r.serviceName.toLowerCase()),
        })),
      }),
    }).catch(() => null);
  };

  const handleAddStoreService = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = newServiceName.trim();
    if (!clean) return;
    const exists = storeServices.some(
      (s) => s.name.toLowerCase() === clean.toLowerCase(),
    );
    if (exists) {
      const nextServices = storeServices.map((s) =>
        s.name.toLowerCase() === clean.toLowerCase() ? { ...s, isActive: true } : s,
      );
      const nextRows = rows.map((r) =>
        r.serviceName.toLowerCase() === clean.toLowerCase() ? { ...r, isActive: true } : r,
      );
      setStoreServices(nextServices);
      setRows(nextRows);
      setNewServiceName('');
      await persistRatesSnapshot(
        nextRows,
        new Set(nextServices.filter((s) => s.isActive).map((s) => s.name.toLowerCase())),
      );
      showToast(`Enabled "${clean}"`);
      return;
    }

    setAddingService(true);
    try {
      const defaultCat =
        selectedCategory === 'All' ? categoryChoices[0] || 'General' : selectedCategory;
      const defaultGarment = garmentSuggestions[0] || rows[0]?.garmentName || 'General';

      const created = await apiFetch('/api/v1/store/services', {
        method: 'POST',
        body: JSON.stringify({
          name: clean,
          serviceType: clean,
          category: defaultCat,
          basePrice: 0,
          isActive: true,
        }),
      }).catch(() => null);

      const nextServices: StoreServiceItem[] = [
        ...storeServices,
        {
          id: String(created?.id || `svc-${Date.now()}`),
          name: clean,
          isActive: true,
        },
      ];
      const nextRows: PriceMappingRow[] = [
        {
          id: `rate-${Date.now()}-${clean}`,
          categoryName: defaultCat,
          garmentName: defaultGarment,
          serviceName: clean,
          basePrice: 0,
          isActive: true,
        },
        ...rows,
      ];

      setStoreServices(nextServices);
      setRows(nextRows);
      setNewServiceName('');

      await persistRatesSnapshot(
        nextRows,
        new Set(nextServices.filter((s) => s.isActive).map((s) => s.name.toLowerCase())),
      );
      showToast(`Added service "${clean}"`);
    } finally {
      setAddingService(false);
    }
  };

  const handleToggleStoreService = async (id: string) => {
    const target = storeServices.find((s) => s.id === id);
    if (!target) return;
    const nextActive = !target.isActive;

    const nextServices = storeServices.map((s) =>
      s.id === id ? { ...s, isActive: nextActive } : s,
    );
    const nextRows = rows.map((r) =>
      r.serviceName.toLowerCase() === target.name.toLowerCase()
        ? { ...r, isActive: nextActive }
        : r,
    );

    setStoreServices(nextServices);
    setRows(nextRows);

    await persistRatesSnapshot(
      nextRows,
      new Set(nextServices.filter((s) => s.isActive).map((s) => s.name.toLowerCase())),
    );
    showToast(`${nextActive ? 'Enabled' : 'Disabled'} "${target.name}"`);
  };

  const handleSaveStoreServices = async () => {
    setSavingServices(true);
    try {
      await persistRatesSnapshot(rows, activeServiceNames);
      showToast('Store service availability saved.');
    } finally {
      setSavingServices(false);
    }
  };

  const handlePriceChange = (id: string, val: string) => {
  const cleaned = val.replace(/^0+(?=\d)/, '');
  const numeric = cleaned === '' ? 0 : Math.max(0, Number(cleaned) || 0);
  setRows((prev) => prev.map((r) => (r.id === id ? { ...r, basePrice: numeric } : r)));
};

  const handleToggleRow = (id: string) => {
    setRows((prev) =>
      prev.map((r) => (r.id === id ? { ...r, isActive: !r.isActive } : r)),
    );
  };

  const openAddGarmentModal = () => {
    const defaultCat =
      selectedCategory !== 'All' ? selectedCategory : categoryChoices[0] || '';
    setModalCategory(defaultCat);
    setModalGarmentName('');
    setModalActiveInPos(true);
    setModalServiceRows(
      storeServices.map((svc, index) => ({
        serviceName: svc.name,
        checked: svc.isActive && index < 2,
        price: '0',
      })),
    );
    setModalOpen(true);
  };

  const toggleModalServiceCheck = (serviceName: string) => {
    setModalServiceRows((prev) =>
      prev.map((m) => (m.serviceName === serviceName ? { ...m, checked: !m.checked } : m)),
    );
  };

  const updateModalServicePrice = (serviceName: string, price: string) => {
    setModalServiceRows((prev) =>
      prev.map((m) => (m.serviceName === serviceName ? { ...m, price } : m)),
    );
  };

  const handleSaveModalGarmentRates = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanGarment = modalGarmentName.trim();
    if (!cleanGarment) {
      alert('Please enter or select a garment name.');
      return;
    }
    const chosen = modalServiceRows.filter((m) => m.checked);
    if (chosen.length === 0) {
      alert('Select at least one service.');
      return;
    }

    const catLabel = modalCategory || categoryChoices[0] || 'General';

    setRows((prev) => {
      const next = [...prev];
      for (const item of chosen) {
        const parsedPrice = Math.max(0, Number(item.price) || 0);
        const existingIdx = next.findIndex(
          (r) =>
            r.categoryName.toLowerCase() === catLabel.toLowerCase() &&
            r.garmentName.toLowerCase() === cleanGarment.toLowerCase() &&
            r.serviceName.toLowerCase() === item.serviceName.toLowerCase(),
        );
        if (existingIdx !== -1) {
          next[existingIdx] = {
            ...next[existingIdx],
            basePrice: parsedPrice,
            isActive: modalActiveInPos,
          };
        } else {
          next.unshift({
            id: `rate-${Date.now()}-${item.serviceName}`,
            categoryName: catLabel,
            garmentName: cleanGarment,
            serviceName: item.serviceName,
            basePrice: parsedPrice,
            isActive: modalActiveInPos,
          });
        }
      }
      return next;
    });

    setModalOpen(false);
    showToast(`Added ${chosen.length} service rate(s) for ${cleanGarment}`);
  };

  const handleSaveRates = async () => {
    setSavingRates(true);
    try {
      await persistRatesSnapshot(rows, activeServiceNames);
      showToast('Garment rates saved.');
    } finally {
      setSavingRates(false);
    }
  };

  const handleSaveBillingRules = async () => {
    setSavingRules(true);
    try {
      const updatedTenant = await apiFetch('/api/v1/store/settings', {
        method: 'PATCH',
        body: JSON.stringify({
          expressFee: Math.max(0, Number(expressFee) || 0),
          gstEnabled,
          gstRate: Math.max(0, Number(gstRate) || 0),
          gstInclusive,
        }),
      }).catch(() => null);

      if (updatedTenant && onTenantUpdated) {
        onTenantUpdated(updatedTenant);
      }
      showToast('Billing rules saved.');
    } finally {
      setSavingRules(false);
    }
  };

  const handleResetPrices = () => {
    setRows((prev) => prev.map((r) => ({ ...r, basePrice: 0 })));
    showToast('All rates reset to ₹0.');
  };

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-7 py-6 space-y-5">
      {toastMsg && (
        <div className="fixed bottom-5 right-5 z-50 bg-slate-900 text-white text-xs font-semibold px-4 py-3 rounded-2xl shadow-xl flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{toastMsg}</span>
        </div>
      )}

      {/* Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl sm:text-[28px] font-extrabold text-slate-900 tracking-tight">
            Services &amp; Pricing
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            Configure store services, garment rates, and billing rules for Counter Billing
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <div className="relative w-full sm:w-64">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter garment or service..."
              className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 bg-white text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500/25 focus:border-indigo-500"
            />
          </div>
          <button
            type="button"
            onClick={openAddGarmentModal}
            className="px-4 py-2 rounded-xl bg-[#4F46E5] hover:bg-indigo-700 text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-xs whitespace-nowrap shrink-0 transition"
          >
            <Plus className="w-4 h-4" />
            <span>Add Garment Rates</span>
          </button>
        </div>
      </div>

      {/* Store Services (Add + Enable / Disable) */}
      <section className="bg-white border border-slate-200/80 rounded-3xl p-5 sm:p-6 shadow-2xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h2 className="text-sm font-extrabold text-slate-900">Store Services</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Add new services or toggle services your store currently offers
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <form onSubmit={handleAddStoreService} className="flex items-center gap-2">
              <input
                type="text"
                value={newServiceName}
                onChange={(e) => setNewServiceName(e.target.value)}
                placeholder="New service name..."
                className="px-3.5 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-900 w-44 sm:w-52 focus:outline-none focus:ring-2 focus:ring-indigo-500/25 focus:border-indigo-500"
              />
              <button
                type="submit"
                disabled={addingService || !newServiceName.trim()}
                className="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-50 shrink-0"
              >
                {addingService ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Plus className="w-3.5 h-3.5" />
                )}
                <span>Add Service</span>
              </button>
            </form>

            <button
              type="button"
              onClick={handleSaveStoreServices}
              disabled={savingServices}
              className="px-3.5 py-2 rounded-xl bg-[#4F46E5] hover:bg-indigo-700 text-white text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-60 shrink-0"
            >
              {savingServices ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Save className="w-3.5 h-3.5" />
              )}
              <span>Save Services</span>
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 pt-1">
          {storeServices.map((svc) => {
            const ServiceIcon = getServiceIcon(svc.name);
            return (
              <div
                key={svc.id}
                className={`px-3 py-1.5 rounded-xl border text-xs font-semibold inline-flex items-center gap-2.5 transition ${
                  svc.isActive
                    ? 'bg-indigo-50/60 border-indigo-200 text-slate-900'
                    : 'bg-slate-50 border-slate-200 text-slate-400'
                }`}
              >
                <span className="inline-flex items-center gap-1.5">
                  <ServiceIcon
                    className={`w-3.5 h-3.5 shrink-0 ${
                      svc.isActive ? 'text-[#4F46E5]' : 'text-slate-400'
                    }`}
                  />
                  <span>{svc.name}</span>
                </span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={svc.isActive}
                  onClick={() => handleToggleStoreService(svc.id)}
                  className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors ${
                    svc.isActive ? 'bg-emerald-500' : 'bg-slate-300'
                  }`}
                  title={svc.isActive ? 'Disable service' : 'Enable service'}
                >
                  <span
                    className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow-xs transition ${
                      svc.isActive ? 'translate-x-4' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>
            );
          })}
        </div>
      </section>

      {/* Category Filter Pills */}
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
              {cat}
            </button>
          );
        })}
      </div>

      {/* Main Split Content */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Card: Garment & Service Price Map */}
        <div className="lg:col-span-8 bg-white border border-slate-200/80 rounded-3xl p-5 sm:p-6 shadow-2xs space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <h2 className="text-sm font-extrabold text-slate-900">
                Garment &amp; Service Price Map
              </h2>
              <button
                type="button"
                onClick={() => setShowOnlyActiveRows((v) => !v)}
                className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border transition ${
                  showOnlyActiveRows
                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                    : 'bg-slate-100 text-slate-600 border-slate-200'
                }`}
              >
                {showOnlyActiveRows ? 'Active Only' : 'All Rows'}
              </button>
            </div>

            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold text-slate-400 tabular-nums">
                {filteredRows.length} items
              </span>
              <button
                type="button"
                onClick={handleResetPrices}
                className="px-2.5 py-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 text-xs font-semibold inline-flex items-center gap-1"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Reset ₹0</span>
              </button>
              <button
                type="button"
                onClick={handleSaveRates}
                disabled={savingRates}
                className="px-3.5 py-1.5 rounded-xl bg-[#4F46E5] hover:bg-indigo-700 text-white text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-60"
              >
                {savingRates ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Save className="w-3.5 h-3.5" />
                )}
                <span>Save Rates</span>
              </button>
            </div>
          </div>

          {loading ? (
            <div className="space-y-2.5">
              {[1, 2, 3, 4, 5].map((n) => (
                <div key={n} className="h-14 rounded-2xl bg-slate-100 animate-pulse" />
              ))}
            </div>
          ) : filteredRows.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-200 py-8 px-4 text-center text-xs text-slate-400">
              No active garment rate mappings in this view. Enable a service above, switch to
              &ldquo;All Rows&rdquo;, or click &ldquo;Add Garment Rates&rdquo;.
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {filteredRows.map((row) => {
                const serviceEnabled = activeServiceNames.has(
                  row.serviceName.toLowerCase(),
                );
                const effectivelyActive = row.isActive && serviceEnabled;

                return (
                  <div
                    key={row.id}
                    className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <GarmentIcon
                        garmentName={row.garmentName}
                        categoryName={row.categoryName}
                        size="sm"
                      />
                      <div className="min-w-0">
                        <p className="text-xs sm:text-sm font-bold text-slate-900 truncate">
                          {row.garmentName}
                        </p>
                        <p className="text-[11px] text-slate-500 truncate">
                          {row.categoryName} → {row.serviceName}
                          {!serviceEnabled ? ' (Service Disabled)' : ''}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-3 self-end sm:self-center shrink-0">
                      <div className="relative w-24">
                        <span className="text-xs font-bold text-slate-500 absolute left-2.5 top-1/2 -translate-y-1/2">
                          ₹
                        </span>
                        <input
  type="number"
  min={0}
  placeholder="0"
  value={row.basePrice === 0 ? '' : row.basePrice}
  onChange={(e) => handlePriceChange(row.id, e.target.value)}
  className="w-full pl-6 pr-2.5 py-1.5 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-900 tabular-nums focus:outline-none focus:ring-2 focus:ring-indigo-500/25 focus:border-indigo-500"
/>
                      </div>

                      <button
                        type="button"
                        role="switch"
                        aria-checked={effectivelyActive}
                        onClick={() => handleToggleRow(row.id)}
                        className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out ${
                          effectivelyActive ? 'bg-emerald-500' : 'bg-slate-300'
                        }`}
                      >
                        <span
                          className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-sm transition duration-200 ease-in-out ${
                            effectivelyActive ? 'translate-x-5' : 'translate-x-0'
                          }`}
                        />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Right Card: Billing Rules */}
        <div className="lg:col-span-4 bg-white border border-slate-200/80 rounded-3xl p-5 sm:p-6 shadow-2xs space-y-5 lg:sticky lg:top-20">
          <h2 className="text-sm font-extrabold text-slate-900">Billing Rules</h2>

          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-slate-700">
              Express Priority Fee (₹)
            </label>
            <input
              type="number"
              min={0}
              value={expressFee}
              onChange={(e) => setExpressFee(e.target.value)}
              className="w-full px-3.5 py-2 rounded-xl border border-slate-200 bg-white text-xs sm:text-sm font-bold text-slate-900 tabular-nums focus:outline-none focus:ring-2 focus:ring-indigo-500/25 focus:border-indigo-500"
            />
          </div>

          <div className="rounded-2xl border border-slate-200/80 bg-[#F8FAFC] p-4 space-y-3">
            <label className="flex items-center justify-between cursor-pointer">
              <span className="text-xs font-bold text-slate-900">Enable GST on Bills</span>
              <input
                type="checkbox"
                checked={gstEnabled}
                onChange={(e) => setGstEnabled(e.target.checked)}
                className="w-4 h-4 rounded accent-[#4F46E5]"
              />
            </label>

            {gstEnabled && (
              <div className="grid grid-cols-2 gap-2.5 pt-2 border-t border-slate-200/70">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    GST Slab
                  </label>
                  <select
                    value={gstRate}
                    onChange={(e) => setGstRate(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-900"
                  >
                    <option value="5">5% GST</option>
                    <option value="12">12% GST</option>
                    <option value="18">18% GST</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Pricing Type
                  </label>
                  <div className="grid grid-cols-2 gap-1 rounded-xl border border-slate-200 bg-white p-1 text-[11px] font-semibold">
                    <button
                      type="button"
                      onClick={() => setGstInclusive(true)}
                      className={`py-1 rounded-lg ${
                        gstInclusive
                          ? 'bg-[#4F46E5] text-white'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Incl.
                    </button>
                    <button
                      type="button"
                      onClick={() => setGstInclusive(false)}
                      className={`py-1 rounded-lg ${
                        !gstInclusive
                          ? 'bg-[#4F46E5] text-white'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Excl.
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={handleSaveBillingRules}
            disabled={savingRules}
            className="w-full py-3 px-4 rounded-2xl bg-[#4F46E5] hover:bg-indigo-700 text-white text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 shadow-xs transition disabled:opacity-60"
          >
            {savingRules ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Saving Rules...</span>
              </>
            ) : (
              <>
                <Save className="w-4 h-4" />
                <span>Save Billing Rules</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Add Garment Rates Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-2xs flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-3xl max-w-xl w-full max-h-[90vh] overflow-hidden shadow-2xl flex flex-col">
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between shrink-0">
              <div>
                <h3 className="text-base font-extrabold text-slate-900">
                  Add Garment Rates
                </h3>
                <p className="text-xs text-slate-500">
                  Choose category, garment name, and services with their rates (₹)
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form
              id="add-garment-rates-form"
              onSubmit={handleSaveModalGarmentRates}
              className="p-6 overflow-y-auto space-y-4 flex-1"
            >
              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-slate-800">
                  1. Category
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {categoryChoices.map((cat) => {
                    const active = modalCategory === cat;
                    return (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => setModalCategory(cat)}
                        className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition ${
                          active
                            ? 'bg-[#4F46E5] text-white border-[#4F46E5]'
                            : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                        }`}
                      >
                        {cat}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-slate-800">
                  2. Garment Name
                </label>
                <input
                  type="text"
                  list="pos-garment-suggestions"
                  required
                  value={modalGarmentName}
                  onChange={(e) => setModalGarmentName(e.target.value)}
                  placeholder="Enter or pick garment name"
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 bg-white text-xs sm:text-sm font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500/25 focus:border-indigo-500"
                />
                <datalist id="pos-garment-suggestions">
                  {garmentSuggestions.map((g) => (
                    <option key={g} value={g} />
                  ))}
                </datalist>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-slate-800">
                    3. Services &amp; Rates (₹)
                  </label>
                  <span className="text-[11px] font-semibold text-indigo-600 tabular-nums">
                    {modalServiceRows.filter((s) => s.checked).length} selected
                  </span>
                </div>

                <div className="max-h-52 overflow-y-auto divide-y divide-slate-100 border border-slate-200 rounded-2xl">
                  {modalServiceRows.map((svc) => {
                    const ServiceIcon = getServiceIcon(svc.serviceName);
                    return (
                      <div
                        key={svc.serviceName}
                        className="px-3.5 py-2.5 flex items-center justify-between gap-3 bg-white"
                      >
                        <label className="flex items-center gap-2.5 cursor-pointer flex-1 min-w-0">
                          <input
                            type="checkbox"
                            checked={svc.checked}
                            onChange={() => toggleModalServiceCheck(svc.serviceName)}
                            className="w-4 h-4 rounded accent-[#4F46E5]"
                          />
                          <ServiceIcon className="w-3.5 h-3.5 text-[#4F46E5] shrink-0" />
                          <span className="text-xs font-semibold text-slate-800 truncate">
                            {svc.serviceName}
                          </span>
                        </label>

                        <div className="relative w-24 shrink-0">
                          <span className="text-xs font-bold text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2">
                            ₹
                          </span>
                          <input
                            type="number"
                            min={0}
                            disabled={!svc.checked}
                            value={svc.price}
                            onChange={(e) =>
                              updateModalServicePrice(svc.serviceName, e.target.value)
                            }
                            className="w-full pl-6 pr-2.5 py-1 rounded-lg border border-slate-200 bg-white text-xs font-bold text-slate-900 tabular-nums disabled:bg-slate-50 disabled:text-slate-400"
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <label className="flex items-center justify-between rounded-2xl border border-slate-200 bg-[#F8FAFC] px-4 py-3 cursor-pointer">
                <span className="text-xs font-bold text-slate-800">
                  Active on Counter Billing
                </span>
                <input
                  type="checkbox"
                  checked={modalActiveInPos}
                  onChange={(e) => setModalActiveInPos(e.target.checked)}
                  className="w-4 h-4 accent-emerald-600 rounded"
                />
              </label>
            </form>

            {/* Bottom-Right Modal Actions */}
            <div className="px-6 py-4 border-t border-slate-100 bg-slate-50/70 flex items-center justify-end gap-2.5 shrink-0">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="px-4 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                form="add-garment-rates-form"
                className="px-5 py-2 rounded-xl bg-[#4F46E5] hover:bg-indigo-700 text-white text-xs font-bold shadow-xs"
              >
                Save Rates
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};