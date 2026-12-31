import React from 'react';
import {
  Check,
  ClipboardCheck,
  Navigation,
  PackageCheck,
  ReceiptText,
  ShoppingBag,
  Sparkles,
  Truck,
  XCircle,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';

export interface DoorstepDeliveryTask {
  id: string;
  type: 'PICKUP' | 'DROP' | string;
  status: 'PENDING' | 'ASSIGNED' | 'EN_ROUTE' | 'COMPLETED' | 'FAILED' | string;
  addressLine?: string | null;
  pincode?: string | null;
  slotDate?: string | null;
  slotWindow?: string | null;
  collectedMode?: string | null;
  collectedAt?: string | null;
}

export interface DoorstepPickupInquiry {
  preferredDate?: string | null;
  slotWindow?: string | null;
  addressLine?: string | null;
  landmark?: string | null;
  pincode?: string | null;
  notes?: string | null;
  status?: string | null;
}

interface DoorstepTrackingTimelineProps {
  order: {
    status?: string | null;
    rackLocation?: string | null;
    totalAmount?: number | string | null;
    paymentMode?: string | null;
    deliveredAt?: string | null;
    createdAt?: string | null;
  };
  storeName: string;
  itemCount: number;
  pickupInquiry?: DoorstepPickupInquiry | null;
  pickupTask?: DoorstepDeliveryTask | null;
  dropTask?: DoorstepDeliveryTask | null;
}

type StepState = 'completed' | 'current' | 'upcoming';

interface TimelineStep {
  id: string;
  title: string;
  activeNote?: string;
  doneMeta?: string;
  badge?: string;
  state: StepState;
  icon: LucideIcon;
  isLive?: boolean;
}

export function formatSlotWindow(slot?: string | null, compact = false): string {
  const normalized = String(slot || '').trim().toUpperCase();
  if (normalized === 'MORNING') return compact ? 'Morning' : 'Morning (8 AM – 12 PM)';
  if (normalized === 'AFTERNOON') return compact ? 'Afternoon' : 'Afternoon (12 – 4 PM)';
  if (normalized === 'EVENING') return compact ? 'Evening' : 'Evening (4 – 8 PM)';
  return slot ? String(slot) : '';
}

export function formatShortDate(value?: string | null): string {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' });
}

function formatCompactTime(value?: string | null): string {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  });
}

export const DoorstepTrackingTimeline: React.FC<DoorstepTrackingTimelineProps> = ({
  order,
  storeName,
  itemCount,
  pickupInquiry,
  pickupTask,
  dropTask,
}) => {
  const orderStatus = String(order.status || 'RECEIVED').toUpperCase();
  const totalAmount = Number(order.totalAmount || 0);
  const hasBill = itemCount > 0 || totalAmount > 0;

  if (orderStatus === 'CANCELLED') {
    return (
      <div className="rounded-xl border border-rose-200 dark:border-rose-900/60 bg-rose-50/70 dark:bg-rose-950/30 px-3.5 py-3 flex items-center gap-2.5">
        <XCircle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" />
        <p className="text-xs font-medium text-rose-800 dark:text-rose-200">
          Order cancelled · Contact {storeName} below if you need help.
        </p>
      </div>
    );
  }

  const pickupStatus = String(pickupTask?.status || '').toUpperCase();
  const dropStatus = String(dropTask?.status || '').toUpperCase();

  const isDelivered = dropStatus === 'COMPLETED' || orderStatus === 'DELIVERED';
  const isOutForDelivery = !isDelivered && dropStatus === 'EN_ROUTE';
  const isReadyForDrop =
    isDelivered || isOutForDelivery || orderStatus === 'READY' || Boolean(dropTask);
  const isPickupCompleted =
    pickupStatus === 'COMPLETED' || hasBill || isReadyForDrop || isDelivered;
  const isPickupEnRoute = !isPickupCompleted && pickupStatus === 'EN_ROUTE';

  const slotDateLabel = formatShortDate(pickupTask?.slotDate || pickupInquiry?.preferredDate);
  const slotCompact = formatSlotWindow(pickupTask?.slotWindow || pickupInquiry?.slotWindow, true);
  const slotFull = formatSlotWindow(pickupTask?.slotWindow || pickupInquiry?.slotWindow, false);
  const slotCompactSummary = [slotDateLabel, slotCompact].filter(Boolean).join(', ');
  const slotFullSummary = [slotDateLabel, slotFull].filter(Boolean).join(' · ');

  const paymentMode = String(dropTask?.collectedMode || order.paymentMode || '').toUpperCase();

  const activeStepNumber = isDelivered
    ? 7
    : isReadyForDrop
      ? 5
      : hasBill
        ? 4
        : isPickupCompleted
          ? 3
          : 2;

  const stepState = (stepNum: number): StepState => {
    if (activeStepNumber > stepNum) return 'completed';
    if (activeStepNumber === stepNum) return 'current';
    return 'upcoming';
  };

  const steps: TimelineStep[] = [
    {
      id: 'confirmed',
      title: 'Pickup Confirmed',
      doneMeta: slotCompactSummary || formatCompactTime(order.createdAt) || 'Approved',
      state: 'completed',
      icon: ClipboardCheck,
    },
    {
      id: 'pickup',
      title: isPickupCompleted
        ? 'Laundry Collected'
        : isPickupEnRoute
          ? 'Partner On The Way'
          : pickupStatus === 'FAILED'
            ? 'Pickup Rescheduled'
            : 'Doorstep Pickup',
      doneMeta: formatCompactTime(pickupTask?.collectedAt) || 'Collected',
      activeNote: isPickupEnRoute
        ? 'Delivery partner is heading to your doorstep'
        : pickupStatus === 'FAILED'
          ? `Missed attempt · Contact ${storeName} to reschedule`
          : slotFullSummary
            ? `Scheduled for ${slotFullSummary}`
            : 'Delivery partner will arrive in your slot',
      badge: isPickupEnRoute ? 'Live' : stepState(2) === 'current' ? 'Next' : undefined,
      state: stepState(2),
      icon: isPickupEnRoute ? Navigation : ShoppingBag,
      isLive: isPickupEnRoute,
    },
    {
      id: 'billing',
      title: hasBill ? 'Bill Estimated' : 'Inspection & Billing',
      doneMeta: `${itemCount} ${itemCount === 1 ? 'item' : 'items'} · ₹${totalAmount.toLocaleString('en-IN')}`,
      activeNote: `Counting & inspecting garments at ${storeName}`,
      badge: stepState(3) === 'current' ? 'Now' : undefined,
      state: stepState(3),
      icon: ReceiptText,
      isLive: stepState(3) === 'current',
    },
    {
      id: 'cleaning',
      title: stepState(4) === 'completed' ? 'Cleaned & Packed' : 'Cleaning & Care',
      doneMeta: order.rackLocation ? `Rack ${order.rackLocation}` : 'Ready',
      activeNote: `Washing, pressing & quality check at ${storeName}`,
      badge: stepState(4) === 'current' ? 'Now' : undefined,
      state: stepState(4),
      icon: Sparkles,
      isLive: stepState(4) === 'current',
    },
    {
      id: 'delivery',
      title: isOutForDelivery
        ? 'Out for Delivery'
        : stepState(5) === 'current'
          ? 'Ready for Delivery'
          : 'Out for Delivery',
      doneMeta: 'Done',
      activeNote: isOutForDelivery
        ? 'Delivery partner is on the way to your doorstep'
        : 'Packed & queued for doorstep drop',
      badge: isOutForDelivery ? 'Live' : stepState(5) === 'current' ? 'Ready' : undefined,
      state: stepState(5),
      icon: Truck,
      isLive: isOutForDelivery || stepState(5) === 'current',
    },
    {
      id: 'completed',
      title: 'Delivered',
      doneMeta:
        [
          paymentMode ? `Paid · ${paymentMode}` : '',
          formatCompactTime(order.deliveredAt || dropTask?.collectedAt),
        ]
          .filter(Boolean)
          .join(' · ') || 'Completed',
      state: isDelivered ? 'completed' : 'upcoming',
      icon: PackageCheck,
    },
  ];

  const statusHeadline = isDelivered
    ? 'Delivered & Completed'
    : isOutForDelivery
      ? 'Out for Delivery'
      : isReadyForDrop
        ? 'Ready for Delivery'
        : hasBill
          ? 'Cleaning in Progress'
          : isPickupCompleted
            ? 'Inspecting & Preparing Bill'
            : isPickupEnRoute
              ? 'Delivery Partner On The Way'
              : 'Pickup Approved';

  const progressPct = isDelivered
    ? 100
    : isOutForDelivery
      ? 86
      : isReadyForDrop
        ? 75
        : hasBill
          ? 60
          : isPickupCompleted
            ? 44
            : isPickupEnRoute
              ? 28
              : 20;

  const stepCounter = isDelivered ? '6 / 6' : `Step ${Math.min(activeStepNumber, 6)} of 6`;

  return (
    <div className="space-y-3.5">
      {/* Minimalist Status Bar */}
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <span
              className={`w-2 h-2 rounded-full shrink-0 ${
                isDelivered ? 'bg-emerald-500' : 'bg-[#4F46E5] animate-pulse'
              }`}
            />
            <span className="text-[13px] font-semibold text-slate-900 dark:text-white truncate">
              {statusHeadline}
            </span>
          </div>
          <span
            className={`text-[11px] font-semibold shrink-0 tabular-nums ${
              isDelivered
                ? 'text-emerald-600 dark:text-emerald-400'
                : 'text-indigo-600 dark:text-indigo-400'
            }`}
          >
            {stepCounter}
          </span>
        </div>

        <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
          <div
            className={`h-full rounded-full transition-all duration-500 ${
              isDelivered
                ? 'bg-emerald-500'
                : 'bg-gradient-to-r from-emerald-500 to-[#4F46E5]'
            }`}
            style={{ width: `${progressPct}%` }}
          />
        </div>
      </div>

      {/* Compact Vertical Icon-and-Label Timeline */}
      <ol className="relative pt-0.5">
        {steps.map((step, idx) => {
          const Icon = step.icon;
          const isLast = idx === steps.length - 1;
          const nextStep = steps[idx + 1];

          const connectorClass =
            step.state === 'completed' && nextStep?.state === 'completed'
              ? 'bg-emerald-400/80 dark:bg-emerald-600'
              : step.state === 'completed' && nextStep?.state === 'current'
                ? 'bg-gradient-to-b from-emerald-400 to-indigo-400'
                : 'bg-slate-200 dark:bg-slate-800';

          return (
            <li
              key={step.id}
              className={`relative flex items-start gap-3 ${isLast ? '' : 'pb-3'}`}
            >
              {/* Centered Vertical Rail */}
              {!isLast && (
                <span
                  aria-hidden="true"
                  className={`absolute left-[13px] top-7 bottom-0 w-[1.5px] ${connectorClass}`}
                />
              )}

              {/* Step Icon Badge */}
              <div className="relative z-10 shrink-0">
                <div
                  className={`w-7 h-7 rounded-lg flex items-center justify-center transition-colors ${
                    step.state === 'completed'
                      ? 'bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-emerald-600 dark:text-emerald-400'
                      : step.state === 'current'
                        ? 'bg-[#4F46E5] text-white ring-4 ring-indigo-500/15'
                        : 'bg-slate-50 dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-700/70 text-slate-400 dark:text-slate-500'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                </div>

                {step.state === 'completed' && (
                  <span
                    aria-hidden="true"
                    className="absolute -bottom-0.5 -right-0.5 w-3.5 h-3.5 rounded-full bg-emerald-500 text-white ring-2 ring-white dark:ring-slate-900 flex items-center justify-center"
                  >
                    <Check className="w-2 h-2 stroke-[3.5]" />
                  </span>
                )}
              </div>

              {/* Step Row Content — Minimalist Progressive Disclosure */}
              {step.state === 'current' ? (
                <div className="flex-1 min-w-0 rounded-xl bg-indigo-50/75 dark:bg-indigo-950/35 border border-indigo-200/75 dark:border-indigo-800/70 px-3 py-2 -mt-0.5">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-bold text-indigo-950 dark:text-indigo-100">
                      {step.title}
                    </p>
                    {step.badge && (
                      <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-indigo-600/10 dark:bg-indigo-400/15 text-indigo-700 dark:text-indigo-300 text-[10px] font-bold shrink-0">
                        {step.isLive && (
                          <span className="w-1.5 h-1.5 rounded-full bg-indigo-600 dark:bg-indigo-400 animate-pulse" />
                        )}
                        {step.badge}
                      </span>
                    )}
                  </div>
                  {step.activeNote && (
                    <p className="text-[11px] text-indigo-900/75 dark:text-indigo-200/80 mt-0.5 leading-snug">
                      {step.activeNote}
                    </p>
                  )}
                </div>
              ) : (
                <div className="flex-1 min-w-0 flex items-center justify-between gap-2 min-h-[28px]">
                  <p
                    className={`text-xs truncate ${
                      step.state === 'completed'
                        ? 'font-medium text-slate-800 dark:text-slate-200'
                        : 'font-normal text-slate-400 dark:text-slate-500'
                    }`}
                  >
                    {step.title}
                  </p>
                  {step.state === 'completed' && step.doneMeta && (
                    <span className="text-[11px] text-slate-400 dark:text-slate-500 shrink-0 tabular-nums">
                      {step.doneMeta}
                    </span>
                  )}
                </div>
              )}
            </li>
          );
        })}
      </ol>
    </div>
  );
};
