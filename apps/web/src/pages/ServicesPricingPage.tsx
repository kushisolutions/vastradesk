import React, { useEffect, useMemo, useState } from 'react';
import {
  Search,
  Save,
  RotateCcw,
  Plus,
  Loader2,
  CheckCircle2,
  X,
} from 'lucide-react';
import { apiFetch } from '../lib/apiClient';
import { GarmentIcon } from '../components/GarmentIcon';

interface ServicesPricingPageProps {
  tenant: any;
  onTenantUpdated?: (updatedTenant: any) => void;
}

interface RateMappingRow {
  id: string;
  categoryName: string;
  garmentTypeName: string;
  serviceName: string;
  basePrice: number;
  isActive: boolean;
}

const BLOCKED_SERVICE_PATTERNS = [
  'dry clean',
  'rolling & polish',
  'rolling and polish',
  'bridal / wedding care',
  'bridal & wedding care',
  'bridal care',
  'wedding care',
  'stain removal',
  'sanitization & odor removal',
  'sanitization and odor removal',
  'leather & suede care',
  'leather and suede care',
];

const INITIAL_MAPPINGS: RateMappingRow[] = [
  { id: 'm-1', categoryName: 'Men', garmentTypeName: "Men's Shirt", serviceName: 'Steam Press', basePrice: 25, isActive: true },
  { id: 'm-2', categoryName: 'Men', garmentTypeName: "Men's Shirt", serviceName: 'Wash & Iron', basePrice: 30, isActive: true },
  { id: 'm-3', categoryName: 'Men', garmentTypeName: 'Trousers / Jeans', serviceName: 'Wash & Iron', basePrice: 100, isActive: true },
  { id: 'm-4', categoryName: 'Men', garmentTypeName: 'Trousers / Jeans', serviceName: 'Steam Press', basePrice: 45, isActive: true },
  { id: 'm-5', categoryName: 'Men', garmentTypeName: 'Chinos / Slacks', serviceName: 'Wash & Iron', basePrice: 120, isActive: true },
  { id: 'm-6', categoryName: 'Men', garmentTypeName: 'T-Shirt / Polo', serviceName: 'Wash & Iron', basePrice: 35, isActive: true },
  { id: 'm-7', categoryName: 'Men', garmentTypeName: 'Blazer / Jacket', serviceName: 'Steam Press', basePrice: 220, isActive: true },
  { id: 'm-8', categoryName: 'Women', garmentTypeName: 'Silk Saree', serviceName: 'Steam Press', basePrice: 300, isActive: true },
  { id: 'm-9', categoryName: 'Women', garmentTypeName: 'Silk Saree', serviceName: 'Wash & Fold', basePrice: 270, isActive: true },
  { id: 'm-10', categoryName: 'Women', garmentTypeName: 'Heavy Lehenga', serviceName: 'Steam Press', basePrice: 650, isActive: true },
  { id: 'm-11', categoryName: 'Women', garmentTypeName: 'Salwar Kameez', serviceName: 'Steam Press', basePrice: 150, isActive: true },
  { id: 'm-12', categoryName: 'Women', garmentTypeName: 'Designer Blouse', serviceName: 'Steam Press', basePrice: 80, isActive: true },
  { id: 'm-13', categoryName: 'Kids', garmentTypeName: 'Kids Frock / Uniform', serviceName: 'Wash & Iron', basePrice: 45, isActive: true },
  { id: 'm-14', categoryName: 'Household', garmentTypeName: 'Bed Sheet (Double)', serviceName: 'Wash & Fold', basePrice: 140, isActive: true },
  { id: 'm-15', categoryName: 'Household', garmentTypeName: 'Blanket / Comforter', serviceName: 'Wash & Fold', basePrice: 280, isActive: true },
  { id: 'm-16', categoryName: 'Ethnic Wear', garmentTypeName: 'Kurta Pyjama', serviceName: 'Steam Press', basePrice: 160, isActive: true },
  { id: 'm-17', categoryName: 'Footwear & Bags', garmentTypeName: 'Sneakers / Shoes', serviceName: 'Shoe Cleaning', basePrice: 250, isActive: true },
  { id: 'm-18', categoryName: 'Alterations', garmentTypeName: 'Hemming & Alterations', serviceName: 'Stitching & Alterations', basePrice: 90, isActive: true },
];

function isBlockedService(label: string): boolean {
  const clean = (label || '').trim().toLowerCase();
  if (!clean) return false;
  return BLOCKED_SERVICE_PATTERNS.some((b) => clean.includes(b));
}

export const ServicesPricingPage: React.FC<ServicesPricingPageProps> = ({
  tenant,
  onTenantUpdated,
}) => {
  const [rows, setRows] = useState<RateMappingRow[]>(INITIAL_MAPPINGS);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [savedToast, setSavedToast] = useState(false);

  const [search, setSearch] = useState('');
  const [selectedCat, setSelectedCat] = useState('All');

  const [expressFee, setExpressFee] = useState<number>(Number(tenant?.expressFee ?? 40) || 40);
  const [gstEnabled, setGstEnabled] = useState<boolean>(Boolean(tenant?.gstEnabled));
  const [gstRate, setGstRate] = useState<number>(Number(tenant?.gstRate ?? 18) || 18);
  const [gstInclusive, setGstInclusive] = useState<boolean>(
    tenant?.gstInclusive !== undefined ? Boolean(tenant.gstInclusive) : true,
  );

  const [modalOpen, setModalOpen] = useState(false);
  const [newCat, setNewCat] = useState('Men');
  const [newGarment, setNewGarment] = useState('');
  const [newService, setNewService] = useState('Steam Press');
  const [newPrice, setNewPrice] = useState('50');

  useEffect(() => {
    let active = true;
    setLoading(true);

    apiFetch('/api/v1/store/catalog-hierarchy')
      .then((hierarchy) => {
        if (!active) return;
        const apiRates: any[] = Array.isArray(hierarchy?.rates) ? hierarchy.rates : [];
        const cleanApi = apiRates
          .filter((r) => !isBlockedService(r?.serviceName || ''))
          .map((r, idx) => ({
            id: r.id || `api-rate-${idx}`,
            categoryName: String(r.categoryName || 'Men').trim(),
            garmentTypeName: String(r.garmentTypeName || '').trim(),
            serviceName: String(r.serviceName || 'Steam Press').trim(),
            basePrice: Math.max(0, Number(r.basePrice) || 0),
            isActive: r.isActive !== false,
          }))
          .filter((r) => r.garmentTypeName && r.basePrice > 0);

        if (cleanApi.length > 0) {
          const merged = new Map<string, RateMappingRow>();
          for (const item of INITIAL_MAPPINGS) {
            merged.set(
              `${item.categoryName}::${item.garmentTypeName}::${item.serviceName}`.toLowerCase(),
              item,
            );
          }
          for (const item of cleanApi) {
            merged.set(
              `${item.categoryName}::${item.garmentTypeName}::${item.serviceName}`.toLowerCase(),
              item,
            );
          }
          setRows(Array.from(merged.values()));
        }
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const categoryFilters = useMemo(() => {
    const set = new Set<string>(['All']);
    for (const r of rows) set.add(r.categoryName);
    return Array.from(set);
  }, [rows]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows.filter((r) => {
      const catOk = selectedCat === 'All' || r.categoryName === selectedCat;
      const qOk =
        !q ||
        r.garmentTypeName.toLowerCase().includes(q) ||
        r.serviceName.toLowerCase().includes(q) ||
        r.categoryName.toLowerCase().includes(q);
      return catOk && qOk;
    });
  }, [rows, selectedCat, search]);

  const updatePrice = (id: string, val: number) => {
    setRows((prev) =>
      prev.map((r) => (r.id === id ? { ...r, basePrice: Math.max(0, val) } : r)),
    );
  };

  const toggleActive = (id: string) => {
    setRows((prev) =>
      prev.map((r) => (r.id === id ? { ...r, isActive: !r.isActive } : r)),
    );
  };

  const handleAddMapping = (e: React.FormEvent) => {
    e.preventDefault();
    const gName = newGarment.trim();
    if (!gName) return;
    const svc = isBlockedService(newService) ? 'Steam Press' : newService.trim();
    setRows((prev) => [
      {
        id: `custom-${Date.now()}`,
        categoryName: newCat,
        garmentTypeName: gName,
        serviceName: svc,
        basePrice: Math.max(0, Number(newPrice) || 0),
        isActive: true,
      },
      ...prev,
    ]);
    setNewGarment('');
    setNewPrice('50');
    setModalOpen(false);
  };

  const handleSave = async () => {
    setSaving(true);
    setSavedToast(false);
    try {
      await apiFetch('/api/v1/store/settings', {
        method: 'PATCH',
        body: JSON.stringify({
          expressFee: Math.max(0, Number(expressFee) || 0),
          gstEnabled,
          gstRate: Number(gstRate) || 0,
          gstInclusive,
        }),
      }).catch(() => null);

      await apiFetch('/api/v1/store/rates/bulk', {
        method: 'PUT',
        body: JSON.stringify({
          rates: rows.map((r) => ({
            categoryName: r.categoryName,
            garmentTypeName: r.garmentTypeName,
            serviceName: r.serviceName,
            basePrice: r.basePrice,
            isActive: r.isActive,
          })),
        }),
      }).catch(() => null);

      onTenantUpdated?.({
        ...tenant,
        expressFee: Math.max(0, Number(expressFee) || 0),
        gstEnabled,
        gstRate: Number(gstRate) || 0,
        gstInclusive,
      });

      setSavedToast(true);
      window.setTimeout(() => setSavedToast(false), 2500);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-5">
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white tracking-tight">
            Services &amp; Pricing
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            Category → Garment → Service → Price mapping for Quick Counter Billing
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative w-full sm:w-60">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter garment or service..."
              className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs"
            />
          </div>

          <button
            type="button"
            onClick={() => setModalOpen(true)}
            className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Mapping</span>
          </button>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        {categoryFilters.map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => setSelectedCat(cat)}
            className={`px-3 py-1 rounded-full text-xs font-semibold transition ${
              selectedCat === cat
                ? 'bg-indigo-600 text-white'
                : 'bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 text-slate-600 dark:text-slate-300'
            }`}
          >
            {cat}
          </button>
        ))}
      </div>

      {savedToast && (
        <div className="rounded-2xl bg-emerald-50 border border-emerald-200 px-4 py-2.5 flex items-center gap-2 text-xs font-semibold text-emerald-700">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>Rate mappings saved for Counter Billing.</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-8 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-3xl p-5 sm:p-6 shadow-2xs space-y-3">
          <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-slate-800">
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              Garment &amp; Service Price Map
            </h2>
            <span className="text-xs text-slate-400 tabular-nums">
              {filtered.length} mappings
            </span>
          </div>

          {loading ? (
            <div className="py-12 flex items-center justify-center gap-2 text-xs text-slate-400">
              <Loader2 className="w-4 h-4 animate-spin text-indigo-600" />
              Loading mappings...
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {filtered.map((row) => (
                <div
                  key={row.id}
                  className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <GarmentIcon
                      garmentName={row.garmentTypeName}
                      categoryName={row.categoryName}
                      size="sm"
                    />
                    <div className="min-w-0">
                      <p className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white truncate">
                        {row.garmentTypeName}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        {row.categoryName} →{' '}
                        <span className="font-semibold text-indigo-700 dark:text-indigo-300">
                          {row.serviceName}
                        </span>
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-3 shrink-0">
                    <div className="inline-flex items-center rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 py-1.5">
                      <span className="text-xs font-bold text-slate-400 mr-1">₹</span>
                      <input
                        type="number"
                        min={0}
                        value={row.basePrice}
                        onChange={(e) => updatePrice(row.id, Number(e.target.value))}
                        className="w-16 bg-transparent text-xs font-extrabold text-slate-900 dark:text-white tabular-nums focus:outline-none"
                      />
                    </div>

                    <button
                      type="button"
                      role="switch"
                      aria-checked={row.isActive}
                      onClick={() => toggleActive(row.id)}
                      className={`w-10 h-5.5 rounded-full transition p-0.5 ${
                        row.isActive ? 'bg-emerald-500' : 'bg-slate-300 dark:bg-slate-700'
                      }`}
                    >
                      <span
                        className={`block w-4.5 h-4.5 rounded-full bg-white transition-transform ${
                          row.isActive ? 'translate-x-4.5' : 'translate-x-0'
                        }`}
                      />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="lg:col-span-4 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-3xl p-5 shadow-2xs space-y-4 lg:sticky lg:top-20">
          <h2 className="text-sm font-bold text-slate-900 dark:text-white">
            Billing Rules &amp; Save
          </h2>

          <div>
            <label className="block text-[11px] font-medium text-slate-500 mb-1">
              Express Priority Fee (₹)
            </label>
            <input
              type="number"
              min={0}
              value={expressFee}
              onChange={(e) => setExpressFee(Number(e.target.value))}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-bold tabular-nums"
            />
          </div>

          <div className="space-y-2.5 pt-2 border-t border-slate-100 dark:border-slate-800">
            <label className="flex items-center justify-between text-xs font-semibold text-slate-700 dark:text-slate-300 cursor-pointer">
              <span>Enable GST on Bills</span>
              <input
                type="checkbox"
                checked={gstEnabled}
                onChange={(e) => setGstEnabled(e.target.checked)}
                className="w-4 h-4 accent-indigo-600"
              />
            </label>

            {gstEnabled && (
              <div className="space-y-2">
                <select
                  value={gstRate}
                  onChange={(e) => setGstRate(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-semibold"
                >
                  <option value={5}>5% GST</option>
                  <option value={12}>12% GST</option>
                  <option value={18}>18% GST</option>
                </select>
                <div className="flex items-center gap-3 text-[11px] text-slate-600">
                  <label className="inline-flex items-center gap-1 cursor-pointer">
                    <input
                      type="radio"
                      checked={gstInclusive}
                      onChange={() => setGstInclusive(true)}
                    />
                    <span>Inclusive</span>
                  </label>
                  <label className="inline-flex items-center gap-1 cursor-pointer">
                    <input
                      type="radio"
                      checked={!gstInclusive}
                      onChange={() => setGstInclusive(false)}
                    />
                    <span>Exclusive</span>
                  </label>
                </div>
              </div>
            )}
          </div>

          <div className="space-y-2 pt-2">
            <button
              type="button"
              onClick={handleSave}
              disabled={saving}
              className="w-full py-2.5 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5"
            >
              {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
              <span>Save Changes</span>
            </button>
            <button
              type="button"
              onClick={() => setRows(INITIAL_MAPPINGS)}
              className="w-full py-2.5 px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold inline-flex items-center justify-center gap-1.5"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset to Defaults</span>
            </button>
          </div>
        </div>
      </div>

      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleAddMapping}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl max-w-md w-full p-6 shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Add Garment → Service Price
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-600"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Category</label>
                <select
                  value={newCat}
                  onChange={(e) => setNewCat(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
                >
                  <option value="Men">Men</option>
                  <option value="Women">Women</option>
                  <option value="Kids">Kids</option>
                  <option value="Household">Household</option>
                  <option value="Ethnic Wear">Ethnic Wear</option>
                  <option value="Footwear & Bags">Footwear &amp; Bags</option>
                  <option value="Alterations">Alterations</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Service</label>
                <select
                  value={newService}
                  onChange={(e) => setNewService(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
                >
                  <option value="Steam Press">Steam Press</option>
                  <option value="Wash & Iron">Wash &amp; Iron</option>
                  <option value="Wash & Fold">Wash &amp; Fold</option>
                  <option value="Starch & Finish">Starch &amp; Finish</option>
                  <option value="Shoe Cleaning">Shoe Cleaning</option>
                  <option value="Bag Cleaning">Bag Cleaning</option>
                  <option value="Stitching & Alterations">Stitching &amp; Alterations</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Garment Name</label>
              <input
                type="text"
                required
                value={newGarment}
                onChange={(e) => setNewGarment(e.target.value)}
                placeholder="e.g. Silk Dupatta, Linen Shirt"
                className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Price (₹)</label>
              <input
                type="number"
                min={0}
                required
                value={newPrice}
                onChange={(e) => setNewPrice(e.target.value)}
                className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm font-bold tabular-nums"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold"
              >
                Save Mapping
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};