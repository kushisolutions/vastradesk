import React, { useMemo } from 'react';
import { Loader2, Trash2 } from 'lucide-react';
import { pickLabel, type AppLanguage } from '../../lib/useLanguage';
import {
  getServiceIcon,
  type PriceMappingRow,
  type ServiceFilterTab,
  type StoreServiceItem,
} from './types';

interface StoreServicesTabProps {
  lang: AppLanguage;
  storeServices: StoreServiceItem[];
  rows: PriceMappingRow[];
  filterTab: ServiceFilterTab;
  deletingServiceId: string | null;
  onToggleService: (id: string) => void;
  onRequestDeleteService: (svc: StoreServiceItem) => void;
}

export const StoreServicesTab: React.FC<StoreServicesTabProps> = ({
  lang,
  storeServices,
  rows,
  filterTab,
  deletingServiceId,
  onToggleService,
  onRequestDeleteService,
}) => {
  const pricedCountByService = useMemo(() => {
    const map = new Map<string, number>();
    for (const r of rows) {
      if (r.isActive && r.basePrice > 0) {
        const key = r.serviceName.toLowerCase();
        map.set(key, (map.get(key) || 0) + 1);
      }
    }
    return map;
  }, [rows]);

  const visibleServices = useMemo(() => {
    if (filterTab === 'ON') return storeServices.filter((s) => s.isActive);
    if (filterTab === 'OFF') return storeServices.filter((s) => !s.isActive);
    return storeServices;
  }, [storeServices, filterTab]);

  if (visibleServices.length === 0) {
    return (
      <div className="bg-white rounded-2xl border border-slate-200/80 p-10 text-center shadow-2xs text-xs font-semibold text-slate-500">
        No services found
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
      {visibleServices.map((svc) => {
        const Icon = getServiceIcon(svc.name);
        const displayName = pickLabel(svc.name, svc.nameTe, lang);
        const pricedCount = pricedCountByService.get(svc.name.toLowerCase()) || 0;

        return (
          <div
            key={svc.id}
            className={`group rounded-2xl border px-4 py-4 flex items-center justify-between gap-3 shadow-2xs transition ${
              svc.isActive
                ? 'bg-white border-slate-200/80 hover:border-slate-300'
                : 'bg-[#F8FAFC] border-slate-200/70'
            }`}
          >
            <div className="flex items-center gap-3 min-w-0">
              <span
                className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                  svc.isActive
                    ? 'bg-[#EEF2FF] text-[#4F46E5]'
                    : 'bg-white text-slate-400 border border-slate-200'
                }`}
              >
                <Icon className="w-4 h-4" />
              </span>
              <span
                className={`text-sm font-extrabold truncate ${
                  svc.isActive ? 'text-slate-900' : 'text-slate-400'
                }`}
              >
                {displayName}
              </span>
              {pricedCount > 0 && (
                <span className="px-2 py-0.5 rounded-md bg-emerald-50 border border-emerald-200/80 text-emerald-700 text-[10px] font-bold tabular-nums shrink-0">
                  {pricedCount}
                </span>
              )}
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                disabled={deletingServiceId === svc.id}
                onClick={() => onRequestDeleteService(svc)}
                title={`Delete ${svc.name}`}
                aria-label={`Delete ${svc.name}`}
                className="p-1.5 rounded-xl text-slate-300 hover:text-rose-600 hover:bg-rose-50 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 focus:opacity-100 disabled:opacity-50 transition"
              >
                {deletingServiceId === svc.id ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Trash2 className="w-3.5 h-3.5" />
                )}
              </button>

              <button
                type="button"
                role="switch"
                aria-checked={svc.isActive}
                aria-label={`Toggle ${svc.name}`}
                onClick={() => onToggleService(svc.id)}
                className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors ${
                  svc.isActive ? 'bg-emerald-500' : 'bg-slate-300'
                }`}
              >
                <span
                  className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-xs transition ${
                    svc.isActive ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>
          </div>
        );
      })}
    </div>
  );
};
