import React from 'react';
import { Users, Sparkles, Clock, MessageCircle } from 'lucide-react';

interface KpiStripProps {
  stats: {
    totalStores: number;
    trialCount: number;
    paidCount: number;
    expiredCount: number;
    suspendedCount: number;
    expiring7dCount: number;
    trialPct: number;
    totalWaUsed: number;
    totalWaQuota: number;
    waBurnPct: number;
  };
  onShowAllStores: () => void;
  onShowExpiring: () => void;
}

export const KpiStrip: React.FC<KpiStripProps> = ({
  stats,
  onShowAllStores,
  onShowExpiring,
}) => {
  return (
    <section
      aria-label="Platform Overview"
      className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 tabular-nums"
    >
      <button
        type="button"
        onClick={onShowAllStores}
        className="text-left bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-4 shadow-2xs hover:border-slate-300 transition space-y-2"
      >
        <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
          <span>Active Stores</span>
          <Users className="w-4 h-4 text-slate-400" />
        </div>
        <div className="flex items-baseline gap-2">
          <span className="text-2xl font-extrabold text-slate-900 dark:text-white">
            {stats.totalStores - stats.suspendedCount}
          </span>
          <span className="text-[11px] font-semibold text-emerald-600">
            {stats.totalStores} total
          </span>
        </div>
        <p className="text-[11px] text-slate-400">
          {stats.suspendedCount} suspended login{stats.suspendedCount === 1 ? '' : 's'}
        </p>
      </button>

      <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-4 shadow-2xs space-y-2">
        <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
          <span>Trial vs. Paid</span>
          <Sparkles className="w-4 h-4 text-[#4F46E5]" />
        </div>
        <div className="flex items-baseline gap-2">
          <span className="text-2xl font-extrabold text-slate-900 dark:text-white">
            {stats.trialCount} Trial
          </span>
          <span className="text-xs font-bold text-[#4F46E5]">· {stats.paidCount} Paid</span>
        </div>
        <p className="text-[11px] text-slate-400">
          {stats.trialPct}% in free trial · {stats.expiredCount} expired
        </p>
      </div>

      <button
        type="button"
        onClick={onShowExpiring}
        className="text-left bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-4 shadow-2xs hover:border-amber-300 transition space-y-2"
      >
        <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
          <span>Expiring Soon (≤ 7d)</span>
          <Clock className="w-4 h-4 text-amber-600" />
        </div>
        <div className="flex items-baseline gap-2">
          <span className="text-2xl font-extrabold text-slate-900 dark:text-white">
            {stats.expiring7dCount}
          </span>
          {stats.expiring7dCount > 0 && (
            <span className="px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 text-[10px] font-bold">
              Action needed
            </span>
          )}
        </div>
        <p className="text-[11px] text-slate-400">
          {stats.expiring7dCount === 0
            ? 'All active renewals healthy'
            : 'Click to filter renewal queue'}
        </p>
      </button>

      <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-4 shadow-2xs space-y-2">
        <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
          <span>Aggregate WA Quota</span>
          <MessageCircle className="w-4 h-4 text-emerald-600" />
        </div>
        <div className="flex items-baseline gap-1.5">
          <span className="text-2xl font-extrabold text-slate-900 dark:text-white">
            {stats.totalWaUsed.toLocaleString('en-IN')}
          </span>
          <span className="text-xs font-semibold text-slate-400">
            / {stats.totalWaQuota.toLocaleString('en-IN')}
          </span>
        </div>
        <div className="h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
          <div
            style={{ width: `${stats.waBurnPct}%` }}
            className="h-full rounded-full bg-[#4F46E5]"
          />
        </div>
      </div>
    </section>
  );
};
