import React, { useEffect, useMemo, useState } from 'react';
import {
  Plus,
  Pencil,
  Trash2,
  Eye,
  EyeOff,
  Loader2,
  Search,
  X,
  Tag,
} from 'lucide-react';
import { apiFetch } from '../lib/apiClient';

const DEFAULT_CATEGORIES = [
  "Men's Wear",
  "Women's Wear",
  'Kids Wear',
  'Household & Linen',
  'Premium & Specialty Care',
  'Footwear & Bags',
  'Alterations & Repairs',
  'Convenience & Add-ons',
];

const DEFAULT_GARMENT_TYPES_BY_CATEGORY: Record<string, string[]> = {
  "Men's Wear": [
    'Shirt / T-Shirt',
    'Formal Shirt',
    'Trousers / Jeans',
    '2-Piece Suit',
    '3-Piece Tuxedo',
    'Blazer / Coat',
    'Kurta Pyjama',
    'Sherwani / Indo-Western',
    'Jacket / Hoodie',
  ],
  "Women's Wear": [
    'Silk Saree',
    'Banarasi / Kanjeevaram Saree',
    'Georgette / Chiffon Saree',
    'Heavy Lehenga',
    'Bridal Lehenga',
    'Salwar Kameez / Kurti',
    'Gown / Evening Dress',
    'Designer Blouse',
  ],
  'Kids Wear': [
    'Kids Shirt / Frock',
    'Kids Suit / Ethnic Wear',
    'School Uniform',
    'Kids Blanket / Hooded Towel',
  ],
  'Household & Linen': [
    'Bedsheet',
    'Double Blanket',
    'Single Blanket',
    'Comforter / Duvet',
    'Curtain (Per Panel)',
    'Pillow / Cushion Cover',
    'Carpet / Rug',
  ],
  'Premium & Specialty Care': [
    'Bridal / Wedding Couture',
    'Leather Jacket',
    'Suede Coat',
    'Cashmere / Wool Shawl',
  ],
  'Footwear & Bags': [
    'Sneakers / Shoes',
    'Leather Shoes / Loafers',
    'Suede / Leather Boots',
    'Handbag / Tote',
    'Backpack / Duffel Bag',
  ],
  'Alterations & Repairs': [
    'Trousers / Jeans',
    'Shirt',
    'Saree / Blouse / Lehenga',
  ],
  'Convenience & Add-ons': ['Express Turnaround'],
};

const DEFAULT_SERVICES = [
  'Dry Clean',
  'Wash & Iron',
  'Wash & Fold',
  'Steam Iron',
  'Regular Iron',
  'Rolling & Polish',
  'Starch & Finish',
  'Stain Removal',
  'Bridal / Wedding Care',
  'Leather & Suede Care',
  'Shoe Cleaning',
  'Bag Cleaning',
  'Sanitization & Odor Removal',
  'Stitching & Alterations',
  'Express Priority',
];

export const RateCardPage: React.FC = () => {
  const [services, setServices] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [filterCategory, setFilterCategory] = useState('');
  const [filterServiceType, setFilterServiceType] = useState('');

  // Add / Edit modal state (Garment Category -> Garment Type -> Garment Service -> Rate)
  const [modalOpen, setModalOpen] = useState(false);
  const [editingService, setEditingService] = useState<any | null>(null);
  const [category, setCategory] = useState("Men's Wear");
  const [garmentType, setGarmentType] = useState('');
  const [serviceType, setServiceType] = useState('Dry Clean');
  const [basePrice, setBasePrice] = useState('0');
  const [isActive, setIsActive] = useState(true);
  const [saving, setSaving] = useState(false);

  // Per-row action loader
  const [busyId, setBusyId] = useState<string | null>(null);

  const loadServices = async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const data = await apiFetch('/api/v1/store/services');
      setServices(Array.isArray(data) ? data : []);
    } catch {
      setServices([]);
    } finally {
      if (!silent) setLoading(false);
    }
  };

  useEffect(() => {
    loadServices();
  }, []);

  const categoryOptions = useMemo(() => {
    const fromData = services.map((s) => (s.category || '').trim()).filter(Boolean);
    return Array.from(new Set([...DEFAULT_CATEGORIES, ...fromData]));
  }, [services]);

  const serviceTypeOptions = useMemo(() => {
    const fromData = services.map((s) => (s.serviceType || '').trim()).filter(Boolean);
    return Array.from(new Set([...DEFAULT_SERVICES, ...fromData]));
  }, [services]);

  const garmentTypeSuggestions = useMemo(() => {
    const preset = DEFAULT_GARMENT_TYPES_BY_CATEGORY[category] || [];
    const fromData = services
      .filter((s) => !category || (s.category || '').toLowerCase() === category.toLowerCase())
      .map((s) => (s.itemName || s.name || '').trim())
      .filter(Boolean);
    return Array.from(new Set([...preset, ...fromData]));
  }, [category, services]);

  const openCreateModal = () => {
    setEditingService(null);
    setCategory("Men's Wear");
    setGarmentType('');
    setServiceType('Dry Clean');
    setBasePrice('0');
    setIsActive(true);
    setModalOpen(true);
  };

  const openEditModal = (svc: any) => {
    setEditingService(svc);
    setCategory(svc.category || "Men's Wear");
    setGarmentType(svc.itemName || svc.name || '');
    setServiceType(svc.serviceType || 'Dry Clean');
    setBasePrice(String(Number(svc.basePrice ?? 0)));
    setIsActive(Boolean(svc.isActive));
    setModalOpen(true);
  };

  const handleSaveService = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanGarmentType = garmentType.trim();
    if (!cleanGarmentType) {
      alert('Please enter or select a Garment Type.');
      return;
    }

    const numericRate =
      basePrice === '' || Number.isNaN(Number(basePrice))
        ? 0
        : Math.max(0, Number(basePrice));

    setSaving(true);
    try {
      const payload = {
        name: cleanGarmentType,
        itemName: cleanGarmentType,
        category,
        serviceType,
        basePrice: numericRate,
        isActive,
      };

      if (editingService) {
        await apiFetch(`/api/v1/store/services/${editingService.id}`, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        });
      } else {
        await apiFetch('/api/v1/store/services', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
      }
      setModalOpen(false);
      await loadServices(true);
    } catch (err: any) {
      alert(err?.message || 'Could not save service item.');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleVisibility = async (svc: any) => {
    setBusyId(svc.id);
    try {
      await apiFetch(`/api/v1/store/services/${svc.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ isActive: !svc.isActive }),
      });
      await loadServices(true);
    } catch (err: any) {
      alert(err?.message || 'Could not update visibility.');
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteService = async (svc: any) => {
    const label = svc.itemName || svc.name;
    if (
      !window.confirm(
        `Delete "${label}" from Services & Pricing? (If already used on past bills, it will be archived safely.)`,
      )
    ) {
      return;
    }
    setBusyId(svc.id);
    try {
      await apiFetch(`/api/v1/store/services/${svc.id}`, { method: 'DELETE' });
      await loadServices(true);
    } catch (err: any) {
      alert(err?.message || 'Could not delete service item.');
    } finally {
      setBusyId(null);
    }
  };

  const filtered = services.filter((s) => {
    const itemLabel = s.itemName || s.name || '';
    const catLabel = s.category || '';
    const svcLabel = s.serviceType || '';

    const catOk =
      !filterCategory || catLabel.toLowerCase() === filterCategory.toLowerCase();
    const svcOk =
      !filterServiceType || svcLabel.toLowerCase() === filterServiceType.toLowerCase();
    const searchOk = `${itemLabel} ${catLabel} ${svcLabel}`
      .toLowerCase()
      .includes(search.toLowerCase());

    return catOk && svcOk && searchOk;
  });

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-6 space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900 dark:text-white tracking-tight">
            Services &amp; Pricing
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            Manage Garment Category → Garment Type → Garment Service → Shop-Specific Pricing for Counter Billing.
          </p>
        </div>

        <button
          type="button"
          onClick={openCreateModal}
          className="px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 shrink-0"
        >
          <Plus className="w-4 h-4" />
          Add Service Item
        </button>
      </div>

      {/* Category, Service & Search Filter Bar */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-3.5 flex flex-col sm:flex-row gap-3">
        <select
          value={filterCategory}
          onChange={(e) => setFilterCategory(e.target.value)}
          className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800 text-xs font-medium"
        >
          <option value="">All Garment Categories</option>
          {categoryOptions.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>

        <select
          value={filterServiceType}
          onChange={(e) => setFilterServiceType(e.target.value)}
          className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800 text-xs font-medium"
        >
          <option value="">All Garment Services</option>
          {serviceTypeOptions.map((st) => (
            <option key={st} value={st}>
              {st}
            </option>
          ))}
        </select>

        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Filter by garment type, category, or service..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-9 pr-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800 text-xs"
          />
        </div>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {[1, 2, 3, 4, 5, 6].map((n) => (
            <div
              key={n}
              className="h-32 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 animate-pulse"
            />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-3xl p-12 text-center">
          <p className="text-base font-semibold text-slate-800 dark:text-white">
            No service items found
          </p>
          <p className="text-xs text-slate-500 mt-1">
            Click <strong>Add Service Item</strong> to configure your store’s garment pricing list.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {filtered.map((svc) => {
            const itemLabel = svc.itemName || svc.name;
            const catLabel = svc.category || "Men's Wear";
            const svcLabel = svc.serviceType || 'Dry Clean';

            return (
              <div
                key={svc.id}
                className={`bg-white dark:bg-slate-900 border rounded-3xl p-5 shadow-sm flex flex-col justify-between gap-4 transition ${
                  svc.isActive
                    ? 'border-slate-200/80 dark:border-slate-800'
                    : 'border-dashed border-slate-300 dark:border-slate-700 opacity-70'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-300 text-[11px] font-medium">
                      <Tag className="w-3 h-3" />
                      {catLabel}
                    </span>
                    <h3 className="text-base font-semibold text-slate-900 dark:text-white mt-2">
                      {itemLabel}
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      Service: <strong className="font-medium text-slate-700 dark:text-slate-300">{svcLabel}</strong>
                    </p>
                  </div>

                  <div className="text-right tabular-nums">
                    <p className="text-xl font-semibold text-slate-900 dark:text-white">
                      ₹{Number(svc.basePrice ?? 0)}
                    </p>
                    <span
                      className={`text-[10px] font-semibold uppercase ${
                        svc.isActive ? 'text-emerald-600' : 'text-slate-400'
                      }`}
                    >
                      {svc.isActive ? 'Visible in POS' : 'Hidden from POS'}
                    </span>
                  </div>
                </div>

                <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
                  <button
                    type="button"
                    disabled={busyId === svc.id}
                    onClick={() => handleToggleVisibility(svc)}
                    className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 inline-flex items-center gap-1.5 disabled:opacity-50"
                  >
                    {busyId === svc.id ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : svc.isActive ? (
                      <EyeOff className="w-3.5 h-3.5 text-amber-600" />
                    ) : (
                      <Eye className="w-3.5 h-3.5 text-emerald-600" />
                    )}
                    {svc.isActive ? 'Hide' : 'Show'}
                  </button>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={busyId === svc.id}
                      onClick={() => openEditModal(svc)}
                      className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50"
                      title="Edit item"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={busyId === svc.id}
                      onClick={() => handleDeleteService(svc)}
                      className="p-2 rounded-xl border border-rose-200 dark:border-rose-900/60 text-rose-600 hover:bg-rose-50"
                      title="Delete item"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Add / Edit Service Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveService}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl max-w-md w-full p-6 shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-semibold text-slate-900 dark:text-white">
                {editingService ? 'Edit Service Item' : 'Add Service Item'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-2 rounded-xl text-slate-400 hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                1. Garment Category
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
              >
                {categoryOptions.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                2. Garment Type
              </label>
              <input
                type="text"
                required
                list="garment-type-suggestions"
                placeholder="e.g. Silk Saree, 2-Piece Suit, Sneakers"
                value={garmentType}
                onChange={(e) => setGarmentType(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
              />
              <datalist id="garment-type-suggestions">
                {garmentTypeSuggestions.map((gt) => (
                  <option key={gt} value={gt} />
                ))}
              </datalist>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  3. Garment Service
                </label>
                <select
                  value={serviceType}
                  onChange={(e) => setServiceType(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
                >
                  {serviceTypeOptions.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  4. Shop Rate (₹)
                </label>
                <input
                  type="number"
                  min={0}
                  step="1"
                  placeholder="0"
                  value={basePrice}
                  onChange={(e) => setBasePrice(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm tabular-nums"
                />
              </div>
            </div>

            <label className="flex items-center gap-2.5 text-xs font-medium text-slate-700 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={isActive}
                onChange={(e) => setIsActive(e.target.checked)}
                className="rounded border-slate-300 text-indigo-600"
              />
              Show this item on the Counter Billing screen
            </label>

            <div className="pt-2 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-60"
              >
                {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                {saving ? 'Saving...' : 'Save Item'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};