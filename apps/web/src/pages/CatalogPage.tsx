import React, { useState } from 'react';
import { Plus, Check, Edit3, Search } from 'lucide-react';
import { ServiceItem } from '../types';
import {
  GarmentIcon,
  ServiceBadge,
  GARMENT_CATEGORIES,
  SERVICE_TYPES,
} from '../components/VisualIcons';

interface CatalogPageProps {
  services: ServiceItem[];
  onAddService: (s: {
    category: string;
    itemName: string;
    serviceType: string;
    basePrice: number;
  }) => Promise<void>;
  onUpdatePrice: (id: string, basePrice: number) => Promise<void>;
  onToggleActive: (id: string) => Promise<void>;
}

export const CatalogPage: React.FC<CatalogPageProps> = ({
  services,
  onAddService,
  onUpdatePrice,
  onToggleActive,
}) => {
  const [category, setCategory] = useState<string>('Garments');
  const [itemName, setItemName] = useState('');
  const [serviceType, setServiceType] = useState<string>('Dry Clean');
  const [basePrice, setBasePrice] = useState('');
  const [search, setSearch] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editPrice, setEditPrice] = useState('');

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!itemName.trim() || !basePrice) return;
    await onAddService({
      category: category.trim(),
      itemName: itemName.trim(),
      serviceType: serviceType.trim(),
      basePrice: Number(basePrice),
    });
    setItemName('');
    setBasePrice('');
  };

  const filtered = services.filter((s) => {
    const q = search.trim().toLowerCase();
    return (
      !q ||
      s.itemName.toLowerCase().includes(q) ||
      s.serviceType.toLowerCase().includes(q) ||
      s.category.toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-slate-100">
            Shop Rate Card
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
            Tap any price to change it, or add new garments for your billing counter.
          </p>
        </div>
        <div className="relative w-full sm:w-72">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
          <input
            type="text"
            placeholder="Search garment or service..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-10 pr-4 py-2.5 text-base sm:text-sm bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 text-slate-900 dark:text-slate-100 rounded-xl"
          />
        </div>
      </div>

      <form onSubmit={handleAdd} className="smooth-card p-4 sm:p-5 space-y-3">
        <h2 className="text-xs font-bold uppercase tracking-wider text-indigo-700 dark:text-indigo-400">
          + Add New Cloth / Service to Rate Card
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
          <div className="space-y-1">
            <label className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
              1. Category
            </label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="w-full px-3.5 py-2.5 text-base sm:text-sm bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-xl font-medium"
            >
              {GARMENT_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1">
            <label className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
              2. Cloth Name *
            </label>
            <input
              type="text"
              placeholder="e.g. Sherwani, Bedsheet"
              value={itemName}
              onChange={(e) => setItemName(e.target.value)}
              className="w-full px-3.5 py-2.5 text-base sm:text-sm bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-xl"
              required
            />
          </div>

          <div className="space-y-1">
            <label className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
              3. Service Type
            </label>
            <select
              value={serviceType}
              onChange={(e) => setServiceType(e.target.value)}
              className="w-full px-3.5 py-2.5 text-base sm:text-sm bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-xl font-medium"
            >
              {SERVICE_TYPES.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1">
            <label className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
              4. Price (₹) *
            </label>
            <input
              type="number"
              inputMode="numeric"
              min="1"
              placeholder="e.g. 250"
              value={basePrice}
              onChange={(e) => setBasePrice(e.target.value)}
              className="w-full px-3.5 py-2.5 text-base sm:text-sm bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-xl font-bold"
              required
            />
          </div>

          <div className="flex items-end">
            <button
              type="submit"
              className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-bold flex items-center justify-center gap-1.5 shadow-sm"
            >
              <Plus className="w-4 h-4" /> Add to Shop
            </button>
          </div>
        </div>
      </form>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {filtered.map((s) => {
          const isEditing = editingId === s.id;
          return (
            <div
              key={s.id}
              className={`smooth-card p-4 flex items-center justify-between gap-3 ${
                !s.isActive ? 'opacity-60' : ''
              }`}
            >
              <div className="flex items-center gap-3 min-w-0">
                <GarmentIcon itemName={s.itemName} category={s.category} />
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-[10px] font-semibold">
                      {s.category}
                    </span>
                    <ServiceBadge serviceType={s.serviceType} />
                  </div>
                  <p className="font-bold text-slate-900 dark:text-slate-100 text-sm sm:text-base mt-1 truncate">
                    {s.itemName}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {isEditing ? (
                  <div className="flex items-center gap-1.5">
                    <input
                      type="number"
                      inputMode="numeric"
                      value={editPrice}
                      onChange={(e) => setEditPrice(e.target.value)}
                      className="w-20 px-2.5 py-1.5 text-base sm:text-sm font-bold bg-slate-50 dark:bg-slate-800 border border-indigo-400 text-slate-900 dark:text-slate-100 rounded-lg"
                    />
                    <button
                      type="button"
                      onClick={async () => {
                        if (Number(editPrice) > 0) {
                          await onUpdatePrice(s.id, Number(editPrice));
                        }
                        setEditingId(null);
                      }}
                      className="p-2 rounded-lg bg-emerald-600 text-white"
                      title="Save Price"
                    >
                      <Check className="w-4 h-4" />
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingId(s.id);
                      setEditPrice(String(s.basePrice));
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-800 hover:bg-indigo-50 dark:hover:bg-indigo-950 text-slate-900 dark:text-slate-100 font-bold text-sm border border-slate-200 dark:border-slate-700"
                    title="Tap to change price"
                  >
                    ₹{s.basePrice}
                    <Edit3 className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => onToggleActive(s.id)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold ${
                    s.isActive
                      ? 'bg-emerald-50 dark:bg-emerald-950/70 text-emerald-700 dark:text-emerald-300'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400'
                  }`}
                >
                  {s.isActive ? 'Shown' : 'Hidden'}
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
