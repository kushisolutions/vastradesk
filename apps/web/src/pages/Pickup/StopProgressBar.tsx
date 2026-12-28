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
      className={`rounded-2xl border px-4 py-3.5 ${
        isCompleted
          ? 'bg-emerald-50/60 border-emerald-200/70'
          : 'bg-slate-50/90 border-slate-200/70'
      }`}
    >
      <div className="relative">
        {/* Background track */}
        <div className="absolute left-4 right-4 top-3.5 h-[3px] rounded-full bg-slate-200 overflow-hidden">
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

            const nodeClass = isCompleted
              ? 'bg-emerald-600 border-emerald-600 text-white'
              : done
                ? 'bg-[#4F46E5] border-[#4F46E5] text-white'
                : active
                  ? 'bg-white border-[#4F46E5] text-[#4F46E5] ring-4 ring-[#4F46E5]/15'
                  : 'bg-white border-slate-200 text-slate-300';

            const labelClass = isCompleted
              ? 'text-emerald-700'
              : done
                ? 'text-[#4338CA]'
                : active
                  ? 'text-slate-900'
                  : 'text-slate-400';

            return (
              <div key={step.label} className={`flex flex-col gap-1.5 ${alignClass}`}>
                <div
                  className={`w-7 h-7 rounded-full flex items-center justify-center border-2 transition-all ${nodeClass}`}
                >
                  {done ? (
                    <Check className="w-3.5 h-3.5 stroke-[2.75]" />
                  ) : (
                    <Icon className="w-3.5 h-3.5" />
                  )}
                </div>
                <span className={`text-[10px] font-bold leading-tight ${labelClass}`}>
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
