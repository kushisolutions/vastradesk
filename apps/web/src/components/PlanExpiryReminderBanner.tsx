import React, { useEffect, useMemo, useState } from 'react';
import { Clock, Sparkles, X } from 'lucide-react';
import { getStorePlanSummary } from '../lib/planTierTheme';

interface PlanExpiryReminderBannerProps {
  tenant?: any;
  onOpenSubscription?: () => void;
  autoHideMs?: number;
}

const DEFAULT_AUTO_HIDE_MS = 60_000; // 1 minute

export const PlanExpiryReminderBanner: React.FC<PlanExpiryReminderBannerProps> = ({
  tenant,
  onOpenSubscription,
  autoHideMs = DEFAULT_AUTO_HIDE_MS,
}) => {
  const [visible, setVisible] = useState(false);

  const reminderInfo = useMemo(() => {
    if (!tenant || String(tenant?.status || '').toUpperCase() === 'SUSPENDED') {
      return null;
    }

    const summary = getStorePlanSummary(tenant);
    if (!summary?.endsAt || summary.accessState === 'EXPIRED') {
      return null;
    }

    const expiryMs = new Date(summary.endsAt).getTime();
    if (Number.isNaN(expiryMs)) return null;

    const remainingMs = expiryMs - Date.now();
    const sevenDaysMs = 7 * 24 * 60 * 60 * 1000;

    if (remainingMs < 0 || remainingMs > sevenDaysMs) {
      return null;
    }

    const daysLeft = Math.max(0, Math.ceil(remainingMs / (24 * 60 * 60 * 1000)));
    const planName = summary.isTrial
      ? '30-Day Free Trial'
      : summary.visual?.shortLabel || String(tenant?.planTier || 'Plan').toUpperCase();

    const expiryDateFormatted = new Date(expiryMs).toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });

    const sessionKey = `vastradesk_expiry_seen_${tenant.id || tenant.storeCode || 'store'}_${expiryMs}`;

    return {
      daysLeft,
      planName,
      isTrial: summary.isTrial,
      expiryDateFormatted,
      sessionKey,
    };
  }, [tenant]);

  useEffect(() => {
    if (!reminderInfo) {
      setVisible(false);
      return;
    }

    try {
      if (window.sessionStorage.getItem(reminderInfo.sessionKey) === '1') {
        setVisible(false);
        return;
      }
      window.sessionStorage.setItem(reminderInfo.sessionKey, '1');
    } catch {
      // Ignore storage restrictions in private browsing
    }

    setVisible(true);

    const timer = window.setTimeout(() => {
      setVisible(false);
    }, autoHideMs);

    return () => window.clearTimeout(timer);
  }, [reminderInfo, autoHideMs]);

  if (!visible || !reminderInfo) return null;

  const urgencyText =
    reminderInfo.daysLeft === 0
      ? 'expires today'
      : reminderInfo.daysLeft === 1
        ? 'expires in 1 day'
        : `expires in ${reminderInfo.daysLeft} days`;

  return (
    <div
      aria-live="polite"
      className="fixed bottom-20 lg:bottom-5 right-3 sm:right-5 z-40 max-w-sm w-[calc(100vw-1.5rem)] sm:w-96 pointer-events-none"
    >
      <div className="pointer-events-auto rounded-2xl bg-white/95 dark:bg-slate-900/95 backdrop-blur border border-amber-300/90 dark:border-amber-700/80 shadow-xl overflow-hidden">
        <div className="p-4 flex items-start gap-3">
          <div className="w-9 h-9 rounded-xl bg-amber-50 dark:bg-amber-950/70 border border-amber-200 dark:border-amber-800 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0 mt-0.5">
            <Clock className="w-4 h-4" />
          </div>

          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-extrabold uppercase tracking-wide text-amber-700 dark:text-amber-300">
                Plan Expiry Reminder
              </span>
              <button
                type="button"
                onClick={() => setVisible(false)}
                aria-label="Dismiss reminder"
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            <p className="text-xs font-bold text-slate-900 dark:text-white leading-snug">
              Your <span className="text-[#4F46E5] dark:text-indigo-400">{reminderInfo.planName}</span>{' '}
              {urgencyText} ({reminderInfo.expiryDateFormatted}).
            </p>

            <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
              {reminderInfo.isTrial
                ? 'Upgrade to Starter, Growth, or Pro to keep billing & WhatsApp quota uninterrupted.'
                : 'Renew your plan to avoid service pause after the cycle ends.'}
            </p>

            {onOpenSubscription && (
              <div className="pt-1.5 flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setVisible(false);
                    onOpenSubscription();
                  }}
                  className="px-3 py-1.5 rounded-xl bg-[#4F46E5] hover:bg-indigo-700 text-white text-[11px] font-bold inline-flex items-center gap-1 transition"
                >
                  <Sparkles className="w-3 h-3" />
                  <span>{reminderInfo.isTrial ? 'Upgrade Plan' : 'Renew Plan'}</span>
                </button>
                <span className="text-[10px] text-slate-400">Auto-hides in 1 min</span>
              </div>
            )}
          </div>
        </div>

        {/* 1-minute countdown progress bar */}
        <div className="h-1 w-full bg-amber-100 dark:bg-amber-950/60">
          <div
            style={{ animationDuration: `${autoHideMs}ms` }}
            className="h-full bg-amber-500 origin-left animate-[shrink_linear_forwards]"
          />
        </div>
      </div>

      <style>{`
        @keyframes shrink {
          from { transform: scaleX(1); }
          to { transform: scaleX(0); }
        }
      `}</style>
    </div>
  );
};