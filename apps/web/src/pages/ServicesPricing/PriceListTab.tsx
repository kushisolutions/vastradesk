import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Camera, Loader2, Plus, Star, X } from 'lucide-react';
import { GarmentIcon } from '../../components/GarmentIcon';
import { pickLabel, type AppLanguage } from '../../lib/useLanguage';
import { tr } from '../../lib/i18n';
import {
  getServiceIcon,
  type CategorySelection,
  type GarmentGroup,
  type PriceMappingRow,
  type StoreServiceItem,
} from './types';

interface PriceListTabProps {
  lang: AppLanguage;
  loading: boolean;
  storeServices: StoreServiceItem[];
  garmentGroups: GarmentGroup[];
  activeServiceNames: Set<string>;
  selectedCategory: CategorySelection;
  selectedService: string;
  searchQuery: string;
  pricedOnly: boolean;
  updatingGarmentId: string | null;
  deletingRateId: string | null;
  onPriceChange: (rowId: string, val: string) => void;
  onRequestDeleteRow: (row: PriceMappingRow) => void;
  onAddServiceToGarment: (group: GarmentGroup, service: StoreServiceItem) => void;
  onToggleGarmentPopular: (group: GarmentGroup) => void;
  onTriggerPhotoUpload: (group: GarmentGroup) => void;
  onResetFilters: () => void;
  onOpenAddGarment: () => void;
}

export const PriceListTab: React.FC<PriceListTabProps> = ({
  lang,
  loading,
  storeServices,
  garmentGroups,
  activeServiceNames,
  selectedCategory,
  selectedService,
  searchQuery,
  pricedOnly,
  updatingGarmentId,
  deletingRateId,
  onPriceChange,
  onRequestDeleteRow,
  onAddServiceToGarment,
  onToggleGarmentPopular,
  onTriggerPhotoUpload,
  onResetFilters,
  onOpenAddGarment,
}) => {
  const [visibleLimit, setVisibleLimit] = useState(30);
  const [openAddPickerForKey, setOpenAddPickerForKey] = useState<string | null>(null);
  const pickerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setVisibleLimit(30);
  }, [selectedCategory, selectedService, searchQuery, pricedOnly]);

  useEffect(() => {
    if (!openAddPickerForKey) return;
    const onOutside = (e: MouseEvent) => {
      if (pickerRef.current && !pickerRef.current.contains(e.target as Node)) {
        setOpenAddPickerForKey(null);
      }
    };
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, [openAddPickerForKey]);

  const activeServices = useMemo(
    () => storeServices.filter((s) => s.isActive),
    [storeServices],
  );

  const filteredGroups = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const svcFilter = selectedService !== 'ALL' ? selectedService.toLowerCase() : null;
    const list: Array<{ group: GarmentGroup; displayRates: PriceMappingRow[] }> = [];

    for (const group of garmentGroups) {
      if (pricedOnly && group.pricedCount === 0) continue;
      if (selectedCategory === 'POPULAR' && !group.isPopular) continue;
      if (
        selectedCategory !== 'POPULAR' &&
        selectedCategory !== 'ALL' &&
        group.categoryName.toLowerCase() !== selectedCategory.toLowerCase()
      ) {
        continue;
      }

      const garmentMatches =
        !q ||
        group.garmentName.toLowerCase().includes(q) ||
        (group.garmentNameTe || '').toLowerCase().includes(q) ||
        group.categoryName.toLowerCase().includes(q);

      const displayRates = group.rates.filter((row) => {
        if (!activeServiceNames.has(row.serviceName.toLowerCase())) return false;
        if (svcFilter && row.serviceName.toLowerCase() !== svcFilter) return false;
        if (pricedOnly && row.basePrice <= 0) return false;
        if (!garmentMatches) {
          const svcMatches =
            row.serviceName.toLowerCase().includes(q) ||
            (row.serviceNameTe || '').toLowerCase().includes(q);
          if (!svcMatches) return false;
        }
        return true;
      });

      if (displayRates.length === 0) continue;
      list.push({ group, displayRates });
    }

    return list;
  }, [
    garmentGroups,
    pricedOnly,
    selectedCategory,
    selectedService,
    searchQuery,
    activeServiceNames,
  ]);

  const visibleGroups = useMemo(
    () => filteredGroups.slice(0, visibleLimit),
    [filteredGroups, visibleLimit],
  );

  const isSingleService = selectedService !== 'ALL';

  if (loading) {
    return (
      <div className="space-y-3">
        {[1, 2, 3, 4].map((n) => (
          <div
            key={n}
            className="bg-white rounded-2xl border border-slate-200/80 p-5 animate-pulse space-y-3 shadow-2xs"
          >
            <div className="h-4 w-40 bg-slate-200 rounded" />
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              <div className="h-10 bg-slate-100 rounded-xl" />
              <div className="h-10 bg-slate-100 rounded-xl" />
              <div className="h-10 bg-slate-100 rounded-xl" />
              <div className="h-10 bg-slate-100 rounded-xl" />
            </div>
          </div>
        ))}
      </div>
    );
  }

  if (filteredGroups.length === 0) {
    return (
      <div className="bg-white rounded-2xl border border-slate-200/80 p-10 text-center shadow-2xs space-y-3">
        <p className="text-sm font-extrabold text-slate-900">No garments found</p>
        <div className="flex items-center justify-center gap-2">
          <button
            type="button"
            onClick={onResetFilters}
            className="px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700"
          >
            Reset Filter
          </button>
          <button
            type="button"
            onClick={onOpenAddGarment}
            className="px-3.5 py-2 rounded-xl bg-[#4F46E5] hover:bg-[#4338CA] text-white text-xs font-bold inline-flex items-center gap-1.5"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{tr('Add Garment', lang)}</span>
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {isSingleService ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {visibleGroups.map(({ group, displayRates }) => {
            const row = displayRates[0];
            if (!row) return null;
            const gLabel = pickLabel(group.garmentName, group.garmentNameTe, lang);
            const isPriced = row.basePrice > 0;

            return (
              <div
                key={row.id}
                className="bg-white rounded-2xl border border-slate-200/80 hover:border-slate-300 px-4 py-3.5 flex items-center justify-between gap-3 shadow-2xs transition"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <GarmentIcon
                    name={group.garmentName}
                    imageUrl={group.imageUrl}
                    slug={group.garmentSlug}
                    size="sm"
                  />
                  <span className="text-sm font-extrabold text-slate-900 truncate">{gLabel}</span>
                </div>

                <div className="relative w-24 shrink-0">
                  <span className="text-xs font-bold text-slate-400 left-3 top-1/2 -translate-y-1/2 absolute">
                    ₹
                  </span>
                  <input
                    type="number"
                    min={0}
                    placeholder="—"
                    aria-label={`${group.garmentName} ${row.serviceName}`}
                    value={row.basePrice === 0 ? '' : row.basePrice}
                    onChange={(e) => onPriceChange(row.id, e.target.value)}
                    className={`w-full pl-6 pr-3 py-1.5 rounded-xl border text-xs font-extrabold text-right tabular-nums focus:outline-none focus:ring-2 focus:ring-indigo-500/25 focus:border-indigo-500 ${
                      isPriced
                        ? 'bg-emerald-50/40 border-emerald-200 text-slate-900'
                        : 'bg-[#F8FAFC] border-slate-200 text-slate-900 placeholder:text-slate-300'
                    }`}
                  />
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        visibleGroups.map(({ group, displayRates }) => {
          const gLabel = pickLabel(group.garmentName, group.garmentNameTe, lang);
          const mappedKeys = new Set(group.rates.map((r) => r.serviceName.toLowerCase()));
          const addableServices = activeServices.filter(
            (svc) => !mappedKeys.has(svc.name.toLowerCase()),
          );
          const isUpdatingMeta =
            Boolean(group.garmentTypeId) && updatingGarmentId === group.garmentTypeId;

          return (
            <div
              key={group.key}
              className="bg-white rounded-2xl border border-slate-200/80 hover:border-slate-300 p-4 sm:p-5 shadow-2xs space-y-3.5 transition"
            >
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="relative group/photo shrink-0">
                    <GarmentIcon
                      name={group.garmentName}
                      imageUrl={group.imageUrl}
                      slug={group.garmentSlug}
                      size="sm"
                    />
                    {group.garmentTypeId && (
                      <button
                        type="button"
                        disabled={isUpdatingMeta}
                        onClick={() => onTriggerPhotoUpload(group)}
                        title={`Photo for ${group.garmentName}`}
                        aria-label={`Update photo for ${group.garmentName}`}
                        className="absolute -bottom-1 -right-1 w-4 h-4 rounded-full bg-white border border-slate-200 shadow-2xs text-slate-500 hover:text-[#4F46E5] flex items-center justify-center opacity-0 group-hover/photo:opacity-100 focus:opacity-100 transition"
                      >
                        {isUpdatingMeta ? (
                          <Loader2 className="w-2.5 h-2.5 animate-spin" />
                        ) : (
                          <Camera className="w-2.5 h-2.5" />
                        )}
                      </button>
                    )}
                  </div>

                  <h3 className="text-sm sm:text-base font-extrabold text-slate-900 truncate">
                    {gLabel}
                  </h3>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  {group.garmentTypeId && (
                    <button
                      type="button"
                      disabled={isUpdatingMeta}
                      onClick={() => onToggleGarmentPopular(group)}
                      title={group.isPopular ? 'Unpin' : 'Popular'}
                      aria-label={`Toggle popular for ${group.garmentName}`}
                      className={`p-1.5 rounded-xl transition ${
                        group.isPopular
                          ? 'text-amber-500'
                          : 'text-slate-300 hover:text-amber-400'
                      }`}
                    >
                      <Star
                        className={`w-4 h-4 ${group.isPopular ? 'fill-amber-400' : ''}`}
                      />
                    </button>
                  )}

                  {addableServices.length > 0 && (
                    <div
                      className="relative"
                      ref={openAddPickerForKey === group.key ? pickerRef : undefined}
                    >
                      <button
                        type="button"
                        onClick={() =>
                          setOpenAddPickerForKey((prev) =>
                            prev === group.key ? null : group.key,
                          )
                        }
                        className="px-2.5 py-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 text-xs font-semibold inline-flex items-center gap-1 transition"
                      >
                        <Plus className="w-3.5 h-3.5 text-[#4F46E5]" />
                        <span>Service</span>
                      </button>

                      {openAddPickerForKey === group.key && (
                        <div className="absolute right-0 top-full mt-1.5 z-30 w-52 max-h-56 overflow-y-auto rounded-2xl border border-slate-200 bg-white shadow-xl p-1 space-y-0.5">
                          {addableServices.map((svc) => {
                            const SvcIcon = getServiceIcon(svc.name);
                            return (
                              <button
                                key={svc.id}
                                type="button"
                                onClick={() => {
                                  onAddServiceToGarment(group, svc);
                                  setOpenAddPickerForKey(null);
                                }}
                                className="w-full px-2.5 py-2 rounded-xl text-left text-xs font-semibold text-slate-700 hover:bg-[#EEF2FF] hover:text-[#4338CA] flex items-center gap-2 transition"
                              >
                                <SvcIcon className="w-3.5 h-3.5 text-[#4F46E5] shrink-0" />
                                <span className="truncate">
                                  {pickLabel(svc.name, svc.nameTe, lang)}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-2.5">
                {displayRates.map((row) => {
                  const sLabel = pickLabel(row.serviceName, row.serviceNameTe, lang);
                  const isPriced = row.basePrice > 0;
                  const isDeleting = deletingRateId === row.id;

                  return (
                    <div
                      key={row.id}
                      className={`group/cell rounded-xl border px-3 py-2 flex items-center justify-between gap-2 transition ${
                        isPriced
                          ? 'bg-emerald-50/35 border-emerald-200/90'
                          : 'bg-[#F8FAFC] border-slate-200/80'
                      }`}
                    >
                      <div className="flex items-center gap-1.5 min-w-0 flex-1">
                        <span className="text-xs font-bold text-slate-700 truncate">
                          {sLabel}
                        </span>
                        <button
                          type="button"
                          disabled={isDeleting}
                          onClick={() => onRequestDeleteRow(row)}
                          title={`Remove ${row.serviceName}`}
                          aria-label={`Remove ${row.serviceName} from ${group.garmentName}`}
                          className="p-0.5 rounded text-slate-300 hover:text-rose-600 opacity-0 group-hover/cell:opacity-100 focus:opacity-100 transition shrink-0"
                        >
                          {isDeleting ? (
                            <Loader2 className="w-3 h-3 animate-spin" />
                          ) : (
                            <X className="w-3 h-3" />
                          )}
                        </button>
                      </div>

                      <div className="relative w-20 shrink-0">
                        <span className="text-[11px] font-bold text-slate-400 left-2 top-1/2 -translate-y-1/2 absolute">
                          ₹
                        </span>
                        <input
                          type="number"
                          min={0}
                          placeholder="—"
                          aria-label={`${group.garmentName} ${row.serviceName}`}
                          value={row.basePrice === 0 ? '' : row.basePrice}
                          onChange={(e) => onPriceChange(row.id, e.target.value)}
                          className="w-full pl-5 pr-2 py-1 rounded-lg border border-slate-200 bg-white text-xs font-extrabold text-slate-900 text-right tabular-nums focus:outline-none focus:ring-2 focus:ring-indigo-500/25 focus:border-indigo-500 placeholder:text-slate-300 placeholder:font-medium"
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })
      )}

      {filteredGroups.length > visibleLimit && (
        <div className="pt-1 text-center">
          <button
            type="button"
            onClick={() => setVisibleLimit((prev) => prev + 30)}
            className="px-5 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700 shadow-2xs transition"
          >
            Load more ({filteredGroups.length - visibleLimit})
          </button>
        </div>
      )}
    </div>
  );
};
