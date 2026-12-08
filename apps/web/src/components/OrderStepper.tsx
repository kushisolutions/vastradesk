import React from 'react';
import { Check, Sparkles, PackageCheck, Truck, XCircle } from 'lucide-react';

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
  const normalized = (status || 'RECEIVED').toUpperCase();

  if (normalized === 'CANCELLED') {
    return (
      <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800/60 text-rose-700 dark:text-rose-300 text-xs font-semibold">
        <XCircle className="w-4 h-4" />
        Order Cancelled
      </div>
    );
  }

  const currentStep =
    normalized === 'DELIVERED' ? 3 : normalized === 'READY' ? 2 : 1;

  const steps = [
    {
      step: 1,
      label: 'In Process',
      sublabel: 'Washing & pressing',
      icon: Sparkles,
    },
    {
      step: 2,
      label: rackLocation ? `Ready · Rack ${rackLocation}` : 'Ready on Rack',
      sublabel: 'Awaiting pickup',
      icon: PackageCheck,
    },
    {
      step: 3,
      label: 'Delivered',
      sublabel: 'Handed over',
      icon: Truck,
    },
  ];

  return (
    <div className="w-full">
      <div className="flex items-center justify-between gap-2">
        {steps.map((item, idx) => {
          const Icon = item.icon;
          const isCompleted = currentStep > item.step;
          const isCurrent = currentStep === item.step;

          return (
            <React.Fragment key={item.step}>
              <div className="flex items-center gap-2.5 min-w-0">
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

                <div className="min-w-0">
                  <p
                    className={`text-xs font-semibold truncate ${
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
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                      {item.sublabel}
                    </p>
                  )}
                </div>
              </div>

              {idx < steps.length - 1 && (
                <div
                  className={`flex-1 h-0.5 rounded-full min-w-[16px] ${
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