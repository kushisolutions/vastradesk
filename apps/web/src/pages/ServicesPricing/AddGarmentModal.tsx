import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Camera, ChevronDown, Loader2, Star, X } from 'lucide-react';
import { GarmentIcon } from '../../components/GarmentIcon';
import { pickLabel, type AppLanguage } from '../../lib/useLanguage';
import { tr } from '../../lib/i18n';
import {
  getServiceIcon,
  type CatalogGarmentTypeItem,
  type ModalServiceRow,
} from './types';

interface AddGarmentModalProps {
  open: boolean;
  lang: AppLanguage;
  categoryChoices: string[];
  modalCategory: string;
  onCategoryChange: (cat: string) => void;
  modalGarmentName: string;
  onGarmentNameChange: (val: string) => void;
  modalGarmentNameTe: string;
  onGarmentNameTeChange: (val: string) => void;
  modalImageUrl: string;
  onImageUrlChange: (val: string) => void;
  modalUploadingImage: boolean;
  onUploadImage: (e: React.ChangeEvent<HTMLInputElement>) => void;
  modalIsPopular: boolean;
  onIsPopularChange: (val: boolean) => void;
  modalActiveInPos: boolean;
  onActiveInPosChange: (val: boolean) => void;
  garmentSuggestions: CatalogGarmentTypeItem[];
  modalServiceRows: ModalServiceRow[];
  onToggleServiceCheck: (serviceName: string) => void;
  onUpdateServicePrice: (serviceName: string, price: string) => void;
  saving: boolean;
  onClose: () => void;
  onSubmit: (e: React.FormEvent) => void;
}

export const AddGarmentModal: React.FC<AddGarmentModalProps> = ({
  open,
  lang,
  categoryChoices,
  modalCategory,
  onCategoryChange,
  modalGarmentName,
  onGarmentNameChange,
  modalGarmentNameTe,
  onGarmentNameTeChange,
  modalImageUrl,
  onImageUrlChange,
  modalUploadingImage,
  onUploadImage,
  modalIsPopular,
  onIsPopularChange,
  modalActiveInPos,
  onActiveInPosChange,
  garmentSuggestions,
  modalServiceRows,
  onToggleServiceCheck,
  onUpdateServicePrice,
  saving,
  onClose,
  onSubmit,
}) => {
  const [garmentMenuOpen, setGarmentMenuOpen] = useState(false);
  const garmentPickerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!garmentMenuOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (garmentPickerRef.current && !garmentPickerRef.current.contains(e.target as Node)) {
        setGarmentMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [garmentMenuOpen]);

  const filteredOptions = useMemo(() => {
    const q = modalGarmentName.trim().toLowerCase();
    if (!q) return garmentSuggestions;
    return garmentSuggestions.filter(
      (g) =>
        g.name.toLowerCase().includes(q) ||
        (g.nameTe || '').toLowerCase().includes(q),
    );
  }, [garmentSuggestions, modalGarmentName]);

  if (!open) return null;

  return (
    <div
      onClick={() => {
        if (!saving) {
          setGarmentMenuOpen(false);
          onClose();
        }
      }}
      className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-2xs flex items-end sm:items-center justify-center p-0 sm:p-4 overflow-hidden overscroll-contain"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-white border border-slate-200 rounded-t-3xl sm:rounded-3xl max-w-xl w-full max-h-[92dvh] overflow-hidden overscroll-contain shadow-2xl flex flex-col pb-[env(safe-area-inset-bottom,0px)] sm:pb-0"
      >
        <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between shrink-0">
          <div>
            <h3 className="text-base font-extrabold text-slate-900">
              Add Custom Garment &amp; Rates
            </h3>
            <p className="text-xs text-slate-500">
              Add a new garment with its photo and service prices (₹)
            </p>
          </div>
          <button
            type="button"
            disabled={saving}
            onClick={() => {
              setGarmentMenuOpen(false);
              onClose();
            }}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form
          id="add-garment-rates-form"
          onSubmit={onSubmit}
          className="p-4 sm:p-6 overflow-y-auto overscroll-contain space-y-4 flex-1"
        >
          <div className="space-y-1.5">
            <label className="block text-xs font-bold text-slate-800">
              {tr('1. Category', lang)}
            </label>
            <div className="flex flex-wrap gap-1.5">
              {categoryChoices.map((cat) => {
                const active = modalCategory === cat;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => {
                      onCategoryChange(cat);
                      onGarmentNameChange('');
                    }}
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

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div ref={garmentPickerRef} className="relative space-y-1.5">
              <label className="block text-xs font-bold text-slate-800">
                {tr('2. Garment Name (English)', lang)}
              </label>
              <div className="relative flex items-center">
                <input
                  type="text"
                  required
                  value={modalGarmentName}
                  onFocus={() => setGarmentMenuOpen(true)}
                  onChange={(e) => {
                    onGarmentNameChange(e.target.value);
                    setGarmentMenuOpen(true);
                  }}
                  placeholder="e.g. Narayanpet Silk Saree"
                  className="w-full px-3.5 pr-9 py-2 rounded-xl border border-slate-200 bg-white text-xs sm:text-sm font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500/25 focus:border-indigo-500"
                />
                <button
                  type="button"
                  onClick={() => setGarmentMenuOpen((v) => !v)}
                  aria-label="Toggle garment suggestions"
                  className="p-2 text-slate-400 hover:text-slate-700 absolute right-1 top-1/2 -translate-y-1/2 rounded-lg"
                >
                  <ChevronDown
                    className={`w-4 h-4 transition-transform ${
                      garmentMenuOpen ? 'rotate-180' : ''
                    }`}
                  />
                </button>
              </div>

              {garmentMenuOpen && filteredOptions.length > 0 && (
                <div className="absolute left-0 right-0 top-full mt-1.5 z-30 max-h-52 overflow-y-auto rounded-2xl border border-slate-200 bg-white shadow-xl divide-y divide-slate-100">
                  {filteredOptions.slice(0, 40).map((g) => (
                    <button
                      key={g.id}
                      type="button"
                      onClick={() => {
                        onGarmentNameChange(g.name);
                        if (g.nameTe) onGarmentNameTeChange(g.nameTe);
                        if (g.imageUrl) onImageUrlChange(g.imageUrl);
                        setGarmentMenuOpen(false);
                      }}
                      className="w-full px-3 py-2 flex items-center gap-2.5 text-left text-xs font-semibold text-slate-800 hover:bg-slate-50"
                    >
                      <GarmentIcon
                        name={g.name}
                        imageUrl={g.imageUrl}
                        slug={g.slug}
                        size="sm"
                      />
                      <div className="min-w-0">
                        <p className="truncate">{g.name}</p>
                        {g.nameTe && (
                          <p className="text-[11px] text-indigo-700 truncate">{g.nameTe}</p>
                        )}
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-bold text-slate-800">
                {tr('Telugu Name (తెలుగు పేరు)', lang)}
              </label>
              <input
                type="text"
                value={modalGarmentNameTe}
                onChange={(e) => onGarmentNameTeChange(e.target.value)}
                placeholder="ఉదా: పట్టు చీర"
                className="w-full px-3.5 py-2 rounded-xl border border-slate-200 bg-white text-xs sm:text-sm font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500/25 focus:border-indigo-500"
              />
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-[#F8FAFC] p-3.5 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <GarmentIcon
                name={modalGarmentName || 'Garment'}
                imageUrl={modalImageUrl || undefined}
                size="md"
              />
              <div className="min-w-0">
                <p className="text-xs font-bold text-slate-800">
                  {tr('Garment Photograph', lang)}
                </p>
                <p className="text-[11px] text-slate-500 truncate">
                  {modalImageUrl ? 'Custom image ready' : 'Auto-matched or upload custom photo'}
                </p>
              </div>
            </div>
            <label className="px-3 py-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700 cursor-pointer inline-flex items-center gap-1.5 shrink-0">
              {modalUploadingImage ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Camera className="w-3.5 h-3.5" />
              )}
              <span>
                {modalUploadingImage ? tr('Uploading...', lang) : tr('Upload Photo', lang)}
              </span>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={onUploadImage}
                className="hidden"
              />
            </label>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-xs font-bold text-slate-800">
                {tr('3. Services & Rates (₹)', lang)}
              </label>
              <span className="text-[11px] font-semibold text-indigo-600 tabular-nums">
                {modalServiceRows.filter((s) => s.checked).length} selected
              </span>
            </div>

            <div className="max-h-48 overflow-y-auto divide-y divide-slate-100 border border-slate-200 rounded-2xl">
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
                        onChange={() => onToggleServiceCheck(svc.serviceName)}
                        className="w-4 h-4 rounded accent-[#4F46E5]"
                      />
                      <ServiceIcon className="w-3.5 h-3.5 text-[#4F46E5] shrink-0" />
                      <span className="text-xs font-semibold text-slate-800 truncate">
                        {pickLabel(svc.serviceName, svc.serviceNameTe, lang)}
                      </span>
                      {!svc.serviceActive && (
                        <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-slate-100 text-slate-500 shrink-0">
                          Turned Off
                        </span>
                      )}
                    </label>

                    <div className="relative w-24 shrink-0">
                      <span className="text-xs font-bold text-slate-400 left-2.5 top-1/2 -translate-y-1/2 absolute">
                        ₹
                      </span>
                      <input
                        type="number"
                        min={0}
                        placeholder="0"
                        disabled={!svc.checked}
                        value={svc.price === '0' ? '' : svc.price}
                        onChange={(e) => onUpdateServicePrice(svc.serviceName, e.target.value)}
                        className="w-full pl-6 pr-2.5 py-1 rounded-lg border border-slate-200 bg-white text-xs font-bold text-slate-900 tabular-nums disabled:bg-slate-50 disabled:text-slate-400"
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <label className="flex items-center justify-between rounded-2xl border border-slate-200 bg-[#F8FAFC] px-3.5 py-2.5 cursor-pointer">
              <span className="text-xs font-bold text-slate-800">
                {tr('Active on POS', lang)}
              </span>
              <input
                type="checkbox"
                checked={modalActiveInPos}
                onChange={(e) => onActiveInPosChange(e.target.checked)}
                className="w-4 h-4 accent-emerald-600 rounded"
              />
            </label>

            <label className="flex items-center justify-between rounded-2xl border border-slate-200 bg-amber-50/50 px-3.5 py-2.5 cursor-pointer">
              <span className="text-xs font-bold text-amber-800 inline-flex items-center gap-1">
                <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-500" />
                <span>{tr('Mark Popular', lang)}</span>
              </span>
              <input
                type="checkbox"
                checked={modalIsPopular}
                onChange={(e) => onIsPopularChange(e.target.checked)}
                className="w-4 h-4 accent-amber-500 rounded"
              />
            </label>
          </div>
        </form>

        <div className="px-6 py-4 border-t border-slate-100 bg-slate-50/70 flex items-center justify-end gap-2.5 shrink-0 rounded-b-3xl">
          <button
            type="button"
            disabled={saving}
            onClick={() => {
              setGarmentMenuOpen(false);
              onClose();
            }}
            className="px-4 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving}
            form="add-garment-rates-form"
            className="px-5 py-2 rounded-xl bg-[#4F46E5] hover:bg-indigo-700 text-white text-xs font-bold shadow-xs inline-flex items-center gap-1.5 disabled:opacity-50"
          >
            {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            <span>{tr('Save Garment & Rates', lang)}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
