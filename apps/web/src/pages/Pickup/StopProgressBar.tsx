import React from 'react';
import { Check, Navigation, PackageCheck, Truck } from 'lucide-react';

interface StopProgressBarProps {
  type: 'PICKUP' | 'DROP';
  status: 'PENDING' | 'ASSIGNED' | 'EN_ROUTE' | 'COMPLETED' | 'FAILED';
}

export const StopProgressBar: React.FC<StopProgressBarProps> = ({ type, status }) => {
  const isDrop = type === 'DROP';
  const isEnRoute = status === 'EN_ROUTE';
  const isCompleted = status === 'COMPLETED';

  const currentStep = isCompleted ? 2 : isEnRoute ? 1 : 0;
  const fillPct = currentStep === 2 ? '100%' : currentStep === 1 ? '50%' : '0%';

  const steps = isDrop
    ? [
        { label: 'Ready', icon: PackageCheck },
        { label: 'On the Way', icon: Navigation },
        { label: 'Delivered', icon: Check },
      ]
    : [
        { label: 'Assigned', icon: Truck },
        { label: 'On the Way', icon: Navigation },
        { label: 'Collected', icon: Check },
      ];

  return (
    <div
      role="progressbar"
      aria-valuemin={1}
      aria-valuemax={3}
      aria-valuenow={currentStep + 1}
      aria-label={isDrop ? 'Delivery progress' : 'Pickup progress'}
      className="py-1"
    >
      <div className="relative">
        {/* Track precisely centered on 24px (w-6 h-6) step circles */}
        <div className="absolute left-3 right-3 top-[11px] h-[2px] rounded-full bg-slate-200 overflow-hidden">
          <div
            style={{ width: fillPct }}
            className={`h-full rounded-full transition-all duration-300 ${
              isCompleted ? 'bg-emerald-500' : 'bg-[#4F46E5]'
            }`}
          />
        </div>

        <div className="relative grid grid-cols-3">
          {steps.map((step, idx) => {
            const Icon = step.icon;
            const done = isCompleted || idx < currentStep;
            const active = !isCompleted && idx === currentStep;
            const alignClass =
              idx === 0
                ? 'items-start text-left'
                : idx === 2
                  ? 'items-end text-right'
                  : 'items-center text-center';

            const nodeClass = isCompleted
              ? 'bg-emerald-600 border-emerald-600 text-white'
              : done
                ? 'bg-emerald-500 border-emerald-500 text-white'
                : active
                  ? 'bg-[#4F46E5] border-[#4F46E5] text-white ring-4 ring-[#4F46E5]/15'
                  : 'bg-white border-slate-200 text-slate-300';

            const labelClass = isCompleted
              ? 'text-emerald-700 font-semibold'
              : done
                ? 'text-emerald-700 font-medium'
                : active
                  ? 'text-slate-900 font-bold'
                  : 'text-slate-400 font-medium';

            return (
              <div key={step.label} className={`flex flex-col gap-1 ${alignClass}`}>
                <div
                  className={`w-6 h-6 rounded-full flex items-center justify-center border-2 transition-all ${nodeClass}`}
                >
                  {done ? (
                    <Check className="w-3 h-3 stroke-[3]" />
                  ) : (
                    <Icon className="w-3 h-3" />
                  )}
                </div>
                <span className={`text-[10px] leading-tight ${labelClass}`}>
                  {step.label}
                </span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
