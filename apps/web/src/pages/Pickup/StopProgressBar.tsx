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

  // Stage index: 0 = Ready/Assigned (waiting to start trip), 1 = On the Way, 2 = Completed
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
      className="rounded-2xl bg-slate-50/80 border border-slate-100 px-4 py-3"
    >
      <div className="relative">
        {/* Background track */}
        <div className="absolute left-4 right-4 top-3.5 h-1 rounded-full bg-slate-200 overflow-hidden">
          <div
            style={{ width: fillPct }}
            className={`h-full rounded-full transition-all duration-300 ${
              isCompleted ? 'bg-emerald-500' : 'bg-[#4F46E5]'
            }`}
          />
        </div>

        {/* Step nodes */}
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

            return (
              <div key={step.label} className={`flex flex-col gap-1.5 ${alignClass}`}>
                <div
                  className={`w-7 h-7 rounded-full flex items-center justify-center border-2 transition-all ${
                    done
                      ? 'bg-emerald-600 border-emerald-600 text-white'
                      : active
                        ? 'bg-[#4F46E5] border-[#4F46E5] text-white ring-4 ring-indigo-500/20'
                        : 'bg-white border-slate-200 text-slate-400'
                  }`}
                >
                  {done ? (
                    <Check className="w-3.5 h-3.5 stroke-[2.75]" />
                  ) : (
                    <Icon className="w-3.5 h-3.5" />
                  )}
                </div>
                <span
                  className={`text-[10px] font-bold leading-tight ${
                    done
                      ? 'text-emerald-700'
                      : active
                        ? 'text-slate-900'
                        : 'text-slate-400'
                  }`}
                >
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
