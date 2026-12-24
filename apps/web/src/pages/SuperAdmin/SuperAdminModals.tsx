import React from 'react';
import { Trash2, Loader2, X } from 'lucide-react';
import { QUOTA_PRESET_VALUES } from './types';

interface DeleteStoreModalProps {
  owner: any | null;
  deleting: boolean;
  onClose: () => void;
  onConfirm: () => void;
}

export const DeleteStoreModal: React.FC<DeleteStoreModalProps> = ({
  owner,
  deleting,
  onClose,
  onConfirm,
}) => {
  if (!owner) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      onClick={() => {
        if (!deleting) onClose();
      }}
      className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-[2px] flex items-center justify-center p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-white dark:bg-slate-900 border border-rose-200 rounded-3xl max-w-md w-full p-6 shadow-2xl space-y-5"
      >
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center shrink-0">
            <Trash2 className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
              Delete Store Permanently?
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Removes <strong>{owner.storeName}</strong> ({owner.storeCode}) and{' '}
              {owner.ordersCount ?? 0} order(s).
            </p>
          </div>
        </div>
        <div className="flex justify-end gap-2">
          <button
            type="button"
            disabled={deleting}
            onClick={onClose}
            className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={deleting}
            onClick={onConfirm}
            className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold inline-flex items-center gap-1.5"
          >
            {deleting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            <span>{deleting ? 'Deleting...' : 'Delete Permanently'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};

interface QuotaModalProps {
  owner: any | null;
  quotaInput: string;
  saving: boolean;
  onQuotaChange: (val: string) => void;
  onClose: () => void;
  onSubmit: (e: React.FormEvent) => void;
}

export const QuotaModal: React.FC<QuotaModalProps> = ({
  owner,
  quotaInput,
  saving,
  onQuotaChange,
  onClose,
  onSubmit,
}) => {
  if (!owner) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-[2px] flex items-center justify-center p-4"
    >
      <form
        onSubmit={onSubmit}
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl max-w-md w-full p-6 shadow-2xl space-y-4"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
              Monthly WhatsApp Quota
            </h3>
            <p className="text-xs text-slate-500">
              {owner.storeName} ({owner.storeCode})
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close quota modal"
            className="p-1.5 rounded-xl text-slate-400 hover:bg-slate-100"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="grid grid-cols-4 gap-2">
          {QUOTA_PRESET_VALUES.map((q) => (
            <button
              key={q}
              type="button"
              onClick={() => onQuotaChange(String(q))}
              className={`py-2 rounded-xl text-xs font-extrabold border tabular-nums ${
                Number(quotaInput) === q
                  ? 'bg-[#4F46E5] text-white border-[#4F46E5]'
                  : 'border-slate-200 dark:border-slate-700'
              }`}
            >
              {q.toLocaleString('en-IN')}
            </button>
          ))}
        </div>
        <input
          type="number"
          min={0}
          max={500000}
          required
          value={quotaInput}
          onChange={(e) => onQuotaChange(e.target.value)}
          className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F8FAFC] dark:bg-slate-800 text-sm font-bold tabular-nums"
        />
        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving}
            className="px-4 py-2 rounded-xl bg-[#4F46E5] text-white text-xs font-bold inline-flex items-center gap-1.5"
          >
            {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            <span>Save Quota</span>
          </button>
        </div>
      </form>
    </div>
  );
};
