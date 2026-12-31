import React from 'react';
import type { AppLanguage } from '../../lib/useLanguage';
import { tr } from '../../lib/i18n';

interface BillingRulesTabProps {
  lang: AppLanguage;
  expressFee: string;
  onExpressFeeChange: (val: string) => void;
  dailyExpressSlotLimit: string;
  onDailyExpressSlotLimitChange: (val: string) => void;
  gstEnabled: boolean;
  onGstEnabledChange: (val: boolean) => void;
  gstRate: string;
  onGstRateChange: (val: string) => void;
  gstInclusive: boolean;
  onGstInclusiveChange: (val: boolean) => void;
}

export const BillingRulesTab: React.FC<BillingRulesTabProps> = ({
  lang,
  expressFee,
  onExpressFeeChange,
  dailyExpressSlotLimit,
  onDailyExpressSlotLimitChange,
  gstEnabled,
  onGstEnabledChange,
  gstRate,
  onGstRateChange,
  gstInclusive,
  onGstInclusiveChange,
}) => {
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
      {/* Express Priority Card */}
      <section className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-2xs space-y-4">
        <h2 className="text-sm font-extrabold text-slate-900">Express Priority</h2>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div className="space-y-1.5">
            <label className="block text-xs font-bold text-slate-700">
              Fee / 10 pcs
            </label>
            <div className="relative">
              <span className="text-xs font-bold text-slate-400 left-3 top-1/2 -translate-y-1/2 absolute">
                ₹
              </span>
              <input
                type="number"
                min={0}
                placeholder="0"
                value={expressFee === '0' ? '' : expressFee}
                onChange={(e) => onExpressFeeChange(e.target.value.replace(/^0+(?=\d)/, ''))}
                className="w-full pl-7 pr-3 py-2 rounded-xl border border-slate-200 bg-white text-sm font-bold text-slate-900 tabular-nums focus:outline-none focus:ring-2 focus:ring-indigo-500/25 focus:border-indigo-500"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-bold text-slate-700">
              {tr('Express Slots / Day', lang)}
            </label>
            <input
              type="number"
              min={0}
              placeholder="Unlimited"
              value={dailyExpressSlotLimit === '0' ? '' : dailyExpressSlotLimit}
              onChange={(e) =>
                onDailyExpressSlotLimitChange(e.target.value.replace(/^0+(?=\d)/, ''))
              }
              className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-sm font-bold text-slate-900 tabular-nums focus:outline-none focus:ring-2 focus:ring-indigo-500/25 focus:border-indigo-500"
            />
          </div>
        </div>
      </section>

      {/* GST Card */}
      <section className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-2xs space-y-4">
        <div className="flex items-center justify-between gap-4">
          <h2 className="text-sm font-extrabold text-slate-900">GST</h2>
          <button
            type="button"
            role="switch"
            aria-checked={gstEnabled}
            aria-label="Enable GST"
            onClick={() => onGstEnabledChange(!gstEnabled)}
            className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors ${
              gstEnabled ? 'bg-[#4F46E5]' : 'bg-slate-300'
            }`}
          >
            <span
              className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-xs transition ${
                gstEnabled ? 'translate-x-5' : 'translate-x-0'
              }`}
            />
          </button>
        </div>

        {gstEnabled && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div className="space-y-1.5">
              <label className="block text-xs font-bold text-slate-700">
                {tr('GST Slab', lang)}
              </label>
              <select
                value={gstRate}
                onChange={(e) => onGstRateChange(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-sm font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500/25 focus:border-indigo-500"
              >
                <option value="5">5%</option>
                <option value="12">12%</option>
                <option value="18">18%</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-bold text-slate-700">Type</label>
              <div className="grid grid-cols-2 gap-1 rounded-xl border border-slate-200 bg-[#F8FAFC] p-1 text-xs font-bold">
                <button
                  type="button"
                  onClick={() => onGstInclusiveChange(true)}
                  className={`py-1.5 rounded-lg transition ${
                    gstInclusive
                      ? 'bg-[#4F46E5] text-white'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tr('Incl.', lang)}
                </button>
                <button
                  type="button"
                  onClick={() => onGstInclusiveChange(false)}
                  className={`py-1.5 rounded-lg transition ${
                    !gstInclusive
                      ? 'bg-[#4F46E5] text-white'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tr('Excl.', lang)}
                </button>
              </div>
            </div>
          </div>
        )}
      </section>
    </div>
  );
};
