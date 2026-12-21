import React from 'react';
import { History, Loader2 } from 'lucide-react';

export interface CustomerLookupStats {
  totalOrders: number;
  lifetimeSpend: number;
  pendingBalance: number;
  lastOrderNumber?: string | null;
  lastRackLocation?: string | null;
  lastOrderAt?: string | null;
}

interface CustomerRecognitionStripProps {
  phoneDigits: string;
  loading: boolean;
  found: boolean;
  stats: CustomerLookupStats | null;
  onOpenHistory: () => void;
}

export const CustomerRecognitionStrip: React.FC<CustomerRecognitionStripProps> = ({
  phoneDigits,
  loading,
  found,
  stats,
  onOpenHistory,
}) => {
  if (phoneDigits.length < 10) return null;

  if (loading) {
    return (
      <div className="rounded-2xl border border-slate-200/80 bg-slate-50 px-3 py-2 flex items-center gap-2 text-[11px] font-semibold text-slate-500">
        <Loader2 className="w-3.5 h-3.5 animate-spin text-[#4F46E5]" />
        <span>Checking customer history...</span>
      </div>
    );
  }

  if (!found || !stats) {
    return (
      <div className="rounded-2xl border border-slate-200/70 bg-[#F8FAFC] px-3 py-1.5 text-[11px] font-semibold text-slate-500">
        New customer — will be saved on billing
      </div>
    );
  }

  const hasDue = stats.pendingBalance > 0;

  return (
    <div
      className={`rounded-2xl border px-3 py-2 flex items-center justify-between gap-2 text-[11px] ${
        hasDue
          ? 'border-amber-200 bg-amber-50/90 text-amber-950'
          : 'border-indigo-200/90 bg-[#EEF2FF]/80 text-slate-900'
      }`}
    >
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-1.5 font-extrabold tabular-nums">
          <span
            className={`w-2 h-2 rounded-full shrink-0 ${
              hasDue ? 'bg-amber-500' : 'bg-[#4F46E5]'
            }`}
          />
          <span>Returning</span>
          <span className="text-slate-400">•</span>
          <span>{stats.totalOrders} orders</span>
          <span className="text-slate-400">•</span>
          <span className={hasDue ? 'text-amber-800' : 'text-emerald-700'}>
            {hasDue ? `₹${stats.pendingBalance.toLocaleString('en-IN')} due` : 'All paid'}
          </span>
        </div>
        {(stats.lastOrderNumber || stats.lastRackLocation) && (
          <p className="text-[10px] font-semibold text-slate-600 truncate mt-0.5 tabular-nums">
            Last: {stats.lastOrderNumber ? `#${stats.lastOrderNumber}` : 'Order'}
            {stats.lastRackLocation ? ` (Rack ${stats.lastRackLocation})` : ''}
          </p>
        )}
      </div>

      <button
        type="button"
        onClick={onOpenHistory}
        className="shrink-0 px-2.5 py-1.5 rounded-xl bg-white border border-slate-200 hover:border-[#4F46E5] text-[#4338CA] font-extrabold inline-flex items-center gap-1 shadow-2xs transition"
      >
        <History className="w-3.5 h-3.5" />
        <span>View History</span>
      </button>
    </div>
  );
};