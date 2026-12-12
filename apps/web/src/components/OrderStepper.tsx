import React from 'react';
import { Check, Sparkles, PackageCheck, Truck, XCircle } from 'lucide-react';
import { useLanguage } from '../lib/useLanguage';
import { tr } from '../lib/i18n';

interface OrderStepperProps {
  status: string;
  rackLocation?: string | null;
  compact?: boolean;
}

export const OrderStepper: React.FC<OrderStepperProps> = ({
  status,
  rackLocation,
  compact = false,
}) => {
  const { lang } = useLanguage();
  const normalized = (status || 'RECEIVED').toUpperCase();

  if (normalized === 'CANCELLED') {
    return (
      <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800/60 text-rose-700 dark:text-rose-300 text-xs font-semibold">
        <XCircle className="w-4 h-4" />
        {tr('Order Cancelled', lang)}
      </div>
    );
  }

  const currentStep =
    normalized === 'DELIVERED' ? 3 : normalized === 'READY' ? 2 : 1;

  const readyLabel = rackLocation
    ? `${tr('Ready', lang)} · ${tr('Rack', lang)} ${rackLocation}`
    : tr('Ready on Rack', lang);

  const steps = [
    {
      step: 1,
      label: tr('In Process', lang),
      sublabel: tr('Washing & pressing', lang),
      icon: Sparkles,
    },
    {
      step: 2,
      label: readyLabel,
      sublabel: tr('Awaiting pickup', lang),
      icon: PackageCheck,
    },
    {
      step: 3,
      label: tr('Delivered', lang),
      sublabel: tr('Handed over', lang),
      icon: Truck,
    },
  ];

  return (
    <div className="w-full">
      <div className="grid grid-cols-3 gap-2 sm:flex sm:items-center sm:justify-between">
        {steps.map((item, idx) => {
          const Icon = item.icon;
          const isCompleted = currentStep > item.step;
          const isCurrent = currentStep === item.step;

          return (
            <React.Fragment key={item.step}>
              <div className="flex flex-col sm:flex-row items-center sm:items-center gap-1.5 sm:gap-2.5 min-w-0 text-center sm:text-left">
                <div
                  className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 transition-all ${
                    isCompleted
                      ? 'bg-emerald-600 text-white'
                      : isCurrent
                        ? item.step === 2
                          ? 'bg-amber-500 text-white ring-4 ring-amber-500/20'
                          : item.step === 3
                            ? 'bg-emerald-600 text-white ring-4 ring-emerald-500/20'
                            : 'bg-indigo-600 text-white ring-4 ring-indigo-500/20'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-400'
                  }`}
                >
                  {isCompleted ? (
                    <Check className="w-3.5 h-3.5 stroke-[2.5]" />
                  ) : (
                    <Icon className="w-3.5 h-3.5" />
                  )}
                </div>

                <div className="min-w-0 w-full sm:w-auto">
                  <p
                    className={`text-[11px] sm:text-xs font-semibold truncate ${
                      isCurrent
                        ? 'text-slate-900 dark:text-white'
                        : isCompleted
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : 'text-slate-400 dark:text-slate-500'
                    }`}
                  >
                    {item.label}
                  </p>
                  {!compact && (
                    <p className="text-[10px] sm:text-[11px] text-slate-500 dark:text-slate-400 truncate hidden sm:block">
                      {item.sublabel}
                    </p>
                  )}
                </div>
              </div>

              {idx < steps.length - 1 && (
                <div
                  className={`hidden sm:block flex-1 h-0.5 rounded-full min-w-[16px] ${
                    currentStep > item.step
                      ? 'bg-emerald-500'
                      : 'bg-slate-200 dark:bg-slate-800'
                  }`}
                />
              )}
            </React.Fragment>
          );
        })}
      </div>
    </div>
  );
};
