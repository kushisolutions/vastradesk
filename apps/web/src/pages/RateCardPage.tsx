import React, { useEffect, useState } from 'react';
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

export const RateCardPage: React.FC = () => {
  const [services, setServices] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');

  // Add / Edit modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editingService, setEditingService] = useState<any | null>(null);
  const [name, setName] = useState('');
  const [category, setCategory] = useState('Dry Clean');
  const [basePrice, setBasePrice] = useState('');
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

  const openCreateModal = () => {
    setEditingService(null);
    setName('');
    setCategory('Dry Clean');
    setBasePrice('');
    setIsActive(true);
    setModalOpen(true);
  };

  const openEditModal = (svc: any) => {
    setEditingService(svc);
    setName(svc.name);
    setCategory(svc.category || 'Dry Clean');
    setBasePrice(String(Number(svc.basePrice)));
    setIsActive(Boolean(svc.isActive));
    setModalOpen(true);
  };

  const handleSaveService = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      if (editingService) {
        await apiFetch(`/api/v1/store/services/${editingService.id}`, {
          method: 'PATCH',
          body: JSON.stringify({
            name: name.trim(),
            category,
            basePrice: Number(basePrice),
            isActive,
          }),
        });
      } else {
        await apiFetch('/api/v1/store/services', {
          method: 'POST',
          body: JSON.stringify({
            name: name.trim(),
            category,
            basePrice: Number(basePrice),
            isActive,
          }),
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
    if (
      !window.confirm(
        `Delete "${svc.name}" from Services & Pricing? (If already used on past bills, it will be archived safely.)`,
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

  const filtered = services.filter((s) =>
    `${s.name} ${s.category || ''}`.toLowerCase().includes(search.toLowerCase()),
  );

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-6 space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
            Services &amp; Pricing
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            Add, edit, delete, or hide garment pricing items shown on your Counter Billing screen.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Filter items..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-9 pr-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
            />
          </div>

          <button
            type="button"
            onClick={openCreateModal}
            className="px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shadow-sm inline-flex items-center gap-1.5 shrink-0"
          >
            <Plus className="w-4 h-4" />
            Add Service Item
          </button>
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
          <p className="text-base font-bold text-slate-800 dark:text-white">
            No service items found
          </p>
          <p className="text-xs text-slate-500 mt-1">
            Click <strong>Add Service Item</strong> to create your store’s garment pricing list.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {filtered.map((svc) => (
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
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-300 text-[11px] font-semibold">
                    <Tag className="w-3 h-3" />
                    {svc.category || 'Dry Clean'}
                  </span>
                  <h3 className="text-base font-bold text-slate-900 dark:text-white mt-2">
                    {svc.name}
                  </h3>
                </div>

                <div className="text-right">
                  <p className="text-xl font-extrabold text-slate-900 dark:text-white">
                    ₹{Number(svc.basePrice)}
                  </p>
                  <span
                    className={`text-[10px] font-bold uppercase ${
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
                  className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 inline-flex items-center gap-1.5 disabled:opacity-50"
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
          ))}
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
              <h3 className="text-lg font-bold text-slate-900 dark:text-white">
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
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Garment / Item Name
              </label>
              <input
                type="text"
                required
                placeholder="e.g. Silk Saree, Formal Shirt, Sneakers"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Service Type
                </label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
                >
                  <option value="Dry Clean">Dry Clean</option>
                  <option value="Steam Press">Steam Press</option>
                  <option value="Wash & Fold">Wash &amp; Fold</option>
                  <option value="Shoe Spa">Shoe Spa</option>
                  <option value="Premium Care">Premium Care</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Rate per Item (₹)
                </label>
                <input
                  type="number"
                  required
                  min={0}
                  step="1"
                  placeholder="e.g. 250"
                  value={basePrice}
                  onChange={(e) => setBasePrice(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
                />
              </div>
            </div>

            <label className="flex items-center gap-2.5 text-xs font-semibold text-slate-700 dark:text-slate-300 cursor-pointer">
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
                className="px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-60"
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