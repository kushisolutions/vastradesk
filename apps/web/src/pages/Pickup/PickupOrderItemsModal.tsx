import React, { useEffect, useMemo, useState } from 'react';
import { Loader2, Minus, Plus, Search, ShoppingBag, X } from 'lucide-react';
import { apiFetch } from '../../lib/apiClient';

export interface DispatchCatalogItem {
  id: string;
  itemName: string;
  serviceType: string;
  category: string;
  pricingUnit: 'PIECE' | 'KG';
  minWeightKg: number | null;
  basePrice: number;
}

export interface ExistingOrderLine {
  serviceId: string;
  quantity: number;
  weightKg?: number | string | null;
  unitPrice: number | string;
  pricingUnit?: string;
  itemNotes?: string | null;
  service?: {
    id: string;
    itemName: string;
    serviceType: string;
    pricingUnit?: string;
  };
}

interface SelectedLine {
  serviceId: string;
  itemName: string;
  serviceType: string;
  pricingUnit: 'PIECE' | 'KG';
  minWeightKg: number | null;
  unitPrice: number;
  quantity: number;
  weightKg: number;
}

interface PickupOrderItemsModalProps {
  open: boolean;
  orderNumber: string;
  customerName: string;
  initialItems?: ExistingOrderLine[];
  initialNotes?: string | null;
  preloadedCatalog?: DispatchCatalogItem[];
  submitLabel?: string;
  submitting?: boolean;
  onClose: () => void;
  onSubmit: (payload: {
    items: Array<{
      serviceId: string;
      quantity: number;
      weightKg?: number;
      unitPrice: number;
      pricingUnit: 'PIECE' | 'KG';
    }>;
    notes?: string;
  }) => Promise<void>;
}

export const PickupOrderItemsModal: React.FC<PickupOrderItemsModalProps> = ({
  open,
  orderNumber,
  customerName,
  initialItems,
  initialNotes,
  preloadedCatalog,
  submitLabel = 'Save Items & Send Bill Alert',
  submitting = false,
  onClose,
  onSubmit,
}) => {
  const [catalog, setCatalog] = useState<DispatchCatalogItem[]>([]);
  const [loadingCatalog, setLoadingCatalog] = useState(false);
  const [search, setSearch] = useState('');
  const [notes, setNotes] = useState(initialNotes || '');
  const [selected, setSelected] = useState<Record<string, SelectedLine>>({});
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setNotes(initialNotes || '');

    const initialMap: Record<string, SelectedLine> = {};
    if (Array.isArray(initialItems)) {
      for (const it of initialItems) {
        const unit =
          String(it.pricingUnit || it.service?.pricingUnit || 'PIECE').toUpperCase() === 'KG'
            ? 'KG'
            : 'PIECE';
        initialMap[it.serviceId] = {
          serviceId: it.serviceId,
          itemName: it.service?.itemName || 'Garment',
          serviceType: it.service?.serviceType || 'Dry Clean',
          pricingUnit: unit,
          minWeightKg: null,
          unitPrice: Number(it.unitPrice || 0),
          quantity: Math.max(1, Number(it.quantity || 1)),
          weightKg: unit === 'KG' ? Math.max(0.5, Number(it.weightKg || 1)) : 1,
        };
      }
    }
    setSelected(initialMap);

    if (Array.isArray(preloadedCatalog)) {
      setCatalog(preloadedCatalog);
      setLoadingCatalog(false);
      return;
    }

    let active = true;
    setLoadingCatalog(true);
    apiFetch('/api/v1/dispatch/catalog', { suppress401Log: true })
      .then((data) => {
        if (!active) return;
        setCatalog(Array.isArray(data) ? (data as DispatchCatalogItem[]) : []);
      })
      .catch((err: any) => {
        if (active) setError(err?.message || 'Could not load store catalog.');
      })
      .finally(() => {
        if (active) setLoadingCatalog(false);
      });

    return () => {
      active = false;
    };
  }, [open, initialItems, initialNotes, preloadedCatalog]);

  const filteredCatalog = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return catalog;
    return catalog.filter(
      (item) =>
        item.itemName.toLowerCase().includes(q) ||
        item.serviceType.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q),
    );
  }, [catalog, search]);

  const selectedList = useMemo(() => Object.values(selected), [selected]);

  const estimatedTotal = useMemo(() => {
    return selectedList.reduce((sum, line) => {
      if (line.pricingUnit === 'KG') {
        const billable = line.minWeightKg
          ? Math.max(line.weightKg, line.minWeightKg)
          : line.weightKg;
        return sum + line.unitPrice * billable;
      }
      return sum + line.unitPrice * line.quantity;
    }, 0);
  }, [selectedList]);

  if (!open) return null;

  const incrementCatalogItem = (item: DispatchCatalogItem) => {
    setSelected((prev) => {
      const existing = prev[item.id];
      if (existing) {
        return {
          ...prev,
          [item.id]: { ...existing, quantity: existing.quantity + 1 },
        };
      }
      return {
        ...prev,
        [item.id]: {
          serviceId: item.id,
          itemName: item.itemName,
          serviceType: item.serviceType,
          pricingUnit: item.pricingUnit,
          minWeightKg: item.minWeightKg,
          unitPrice: item.basePrice,
          quantity: 1,
          weightKg: item.minWeightKg && item.minWeightKg > 0 ? item.minWeightKg : 1,
        },
      };
    });
  };

  const updateQty = (serviceId: string, delta: number) => {
    setSelected((prev) => {
      const current = prev[serviceId];
      if (!current) return prev;
      const nextQty = current.quantity + delta;
      if (nextQty <= 0) {
        const clone = { ...prev };
        delete clone[serviceId];
        return clone;
      }
      return { ...prev, [serviceId]: { ...current, quantity: nextQty } };
    });
  };

  const updateWeight = (serviceId: string, nextWeight: number) => {
    setSelected((prev) => {
      const current = prev[serviceId];
      if (!current) return prev;
      return {
        ...prev,
        [serviceId]: { ...current, weightKg: Number.isFinite(nextWeight) ? nextWeight : 0 },
      };
    });
  };

  const handleSave = async () => {
    if (selectedList.length === 0) {
      setError('Add at least one garment item before saving.');
      return;
    }
    for (const line of selectedList) {
      if (line.pricingUnit === 'KG' && (!line.weightKg || line.weightKg <= 0)) {
        setError(`Enter a valid weight (> 0 kg) for ${line.itemName}.`);
        return;
      }
    }
    setError(null);
    await onSubmit({
      items: selectedList.map((line) => ({
        serviceId: line.serviceId,
        quantity: line.quantity,
        ...(line.pricingUnit === 'KG' ? { weightKg: line.weightKg } : {}),
        unitPrice: line.unitPrice,
        pricingUnit: line.pricingUnit,
      })),
      notes: notes.trim() || undefined,
    });
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Update collected items for ${orderNumber}`}
      className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-2xs flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={() => {
        if (!submitting) onClose();
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-white border border-slate-200 rounded-t-3xl sm:rounded-3xl max-w-2xl w-full max-h-[90dvh] flex flex-col overflow-hidden shadow-2xl"
      >
        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-extrabold text-slate-900">
              Update Items &amp; Estimate Bill · {orderNumber}
            </h2>
            <p className="text-xs text-slate-500">
              {customerName} · Saving automatically sends the estimated bill to customer WhatsApp.
            </p>
          </div>
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            aria-label="Close items modal"
            className="p-2 rounded-xl text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {error && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-700">
              {error}
            </div>
          )}

          {/* Selected items summary */}
          {selectedList.length > 0 && (
            <div className="rounded-2xl border border-indigo-200/80 bg-[#EEF2FF]/50 p-3.5 space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-extrabold text-[#4338CA] inline-flex items-center gap-1.5">
                  <ShoppingBag className="w-3.5 h-3.5" />
                  Collected Garments ({selectedList.reduce((s, l) => s + l.quantity, 0)} pcs)
                </span>
                <span className="font-extrabold text-slate-900 tabular-nums">
                  Est. ₹{Math.round(estimatedTotal).toLocaleString('en-IN')}
                </span>
              </div>
              <div className="space-y-1.5">
                {selectedList.map((line) => (
                  <div
                    key={line.serviceId}
                    className="flex items-center justify-between gap-2 bg-white rounded-xl border border-slate-200/80 px-3 py-2 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="font-bold text-slate-900 truncate">{line.itemName}</p>
                      <p className="text-[11px] text-slate-500 tabular-nums">
                        {line.serviceType} · ₹{line.unitPrice}/
                        {line.pricingUnit === 'KG' ? 'kg' : 'pc'}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      {line.pricingUnit === 'KG' && (
                        <input
                          type="number"
                          step="0.25"
                          min="0.25"
                          value={line.weightKg}
                          onChange={(e) => updateWeight(line.serviceId, Number(e.target.value))}
                          className="w-16 px-2 py-1 rounded-lg border border-slate-200 text-xs font-bold text-center tabular-nums"
                          aria-label={`Weight in kg for ${line.itemName}`}
                        />
                      )}
                      <div className="inline-flex items-center gap-1 bg-slate-100 rounded-lg p-0.5">
                        <button
                          type="button"
                          onClick={() => updateQty(line.serviceId, -1)}
                          className="p-1 rounded hover:bg-white text-slate-700"
                          aria-label={`Decrease ${line.itemName}`}
                        >
                          <Minus className="w-3 h-3" />
                        </button>
                        <span className="w-6 text-center font-extrabold tabular-nums">
                          {line.quantity}
                        </span>
                        <button
                          type="button"
                          onClick={() => updateQty(line.serviceId, 1)}
                          className="p-1 rounded hover:bg-white text-slate-700"
                          aria-label={`Increase ${line.itemName}`}
                        >
                          <Plus className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Catalog search & quick-add */}
          <div className="space-y-2.5">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search garment or service (e.g. Shirt, Saree, Dry Clean)..."
                className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-slate-200 bg-white text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500/25 focus:border-indigo-500"
              />
            </div>

            {loadingCatalog ? (
              <div className="py-8 flex items-center justify-center gap-2 text-xs text-slate-500">
                <Loader2 className="w-4 h-4 animate-spin text-[#4F46E5]" />
                <span>Loading store rate card...</span>
              </div>
            ) : filteredCatalog.length === 0 ? (
              <p className="text-xs text-slate-500 text-center py-6">
                No matching items found. Make sure prices are set in Services &amp; Pricing.
              </p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-60 overflow-y-auto pr-0.5">
                {filteredCatalog.slice(0, 60).map((item) => {
                  const chosenQty = selected[item.id]?.quantity || 0;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => incrementCatalogItem(item)}
                      className={`p-3 rounded-xl border text-left flex items-center justify-between gap-2 transition ${
                        chosenQty > 0
                          ? 'border-[#4F46E5] bg-[#EEF2FF]/60'
                          : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50'
                      }`}
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-slate-900 truncate">
                          {item.itemName}
                        </p>
                        <p className="text-[11px] text-slate-500 truncate">
                          {item.serviceType}
                        </p>
                      </div>
                      <div className="text-right shrink-0 tabular-nums">
                        <p className="text-xs font-extrabold text-[#4338CA]">
                          ₹{item.basePrice}
                          <span className="text-[10px] font-semibold text-slate-400">
                            /{item.pricingUnit === 'KG' ? 'kg' : 'pc'}
                          </span>
                        </p>
                        {chosenQty > 0 && (
                          <span className="text-[10px] font-bold text-emerald-700">
                            ×{chosenQty} added
                          </span>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Inspection / Stain Notes (Optional)
            </label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="e.g. Collar stain on white shirt, delicate embroidery"
              className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-xs text-slate-900"
            />
          </div>
        </div>

        <div className="px-5 py-4 border-t border-slate-100 bg-[#F8FAFC] flex items-center justify-between gap-3">
          <div className="text-xs tabular-nums">
            <span className="text-slate-500 block">Estimated Subtotal</span>
            <span className="text-base font-extrabold text-slate-900">
              ₹{Math.round(estimatedTotal).toLocaleString('en-IN')}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={submitting}
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-700"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={submitting || selectedList.length === 0}
              onClick={() => void handleSave()}
              className="px-4 py-2.5 rounded-xl bg-[#4F46E5] hover:bg-[#4338CA] disabled:opacity-50 text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-xs transition"
            >
              {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>{submitLabel}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
