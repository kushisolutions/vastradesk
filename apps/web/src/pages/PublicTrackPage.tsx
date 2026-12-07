import React from 'react';
import {
  CheckCircle2,
  Clock,
  MapPin,
  ArrowLeft,
  ExternalLink,
} from 'lucide-react';
import { Order } from '../types';
import { ThemeMode } from '../lib/useTheme';
import { VastraDeskLogo, ThemeToggle, GarmentIcon } from '../components/VisualIcons';

interface PublicTrackPageProps {
  order: Order;
  storeName: string;
  upiVpa: string;
  theme?: ThemeMode;
  onToggleTheme?: () => void;
  onBack?: () => void;
}

const STEPS = ['RECEIVED', 'IN_PROCESS', 'READY', 'DELIVERED'] as const;

export const PublicTrackPage: React.FC<PublicTrackPageProps> = ({
  order,
  storeName,
  upiVpa,
  theme = 'light',
  onToggleTheme,
  onBack,
}) => {
  const due = Math.max(0, order.totalAmount - order.paidAmount);
  const currentIdx = STEPS.indexOf(order.status as any);
  const upiLink =
    upiVpa && due > 0
      ? `upi://pay?pa=${encodeURIComponent(upiVpa)}&pn=${encodeURIComponent(
          storeName,
        )}&am=${due}&cu=INR&tn=${encodeURIComponent(order.orderNumber)}`
      : null;

  return (
    <div className="max-w-lg mx-auto space-y-4">
      <div className="flex items-center justify-between gap-2">
        {onBack ? (
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-slate-100"
          >
            <ArrowLeft className="w-4 h-4" /> Back to Store Dashboard
          </button>
        ) : (
          <span />
        )}
        {onToggleTheme && <ThemeToggle theme={theme} onToggle={onToggleTheme} showLabel />}
      </div>

      <div className="smooth-card p-5 sm:p-6 space-y-5">
        <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-4">
          <div className="flex items-center gap-2.5">
            <VastraDeskLogo className="w-10 h-10 rounded-xl shrink-0" />
            <div>
              <h1 className="font-bold text-slate-900 dark:text-slate-100 text-base">
                {storeName}
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400">Digital Garment Receipt</p>
            </div>
          </div>
          <div className="text-right">
            <p className="font-bold text-indigo-700 dark:text-indigo-400 text-sm">
              {order.orderNumber}
            </p>
            <p className="text-[11px] text-slate-400">Due {order.expectedDeliveryAt}</p>
          </div>
        </div>

        <div className="grid grid-cols-4 gap-1.5 text-center">
          {STEPS.map((step, idx) => {
            const done = currentIdx >= idx;
            return (
              <div key={step} className="space-y-1.5">
                <div
                  className={`h-1.5 rounded-full ${
                    done ? 'bg-indigo-600 dark:bg-indigo-500' : 'bg-slate-200 dark:bg-slate-800'
                  }`}
                />
                <p
                  className={`text-[10px] font-bold ${
                    done ? 'text-indigo-700 dark:text-indigo-400' : 'text-slate-400'
                  }`}
                >
                  {step.replace('_', ' ')}
                </p>
              </div>
            );
          })}
        </div>

        {order.rackLocation && (
          <div className="p-3 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-100 dark:border-indigo-800/60 flex items-center gap-2 text-xs font-semibold text-indigo-900 dark:text-indigo-200">
            <MapPin className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
            Ready at Counter Rack: <span className="font-bold">{order.rackLocation}</span>
          </div>
        )}

        <div className="space-y-2">
          <p className="text-xs font-bold uppercase tracking-wider text-slate-400">
            Garments ({order.customerName})
          </p>
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {order.items.map((item) => (
              <div key={item.id} className="py-2.5 flex items-center justify-between gap-2 text-sm">
                <div className="flex items-center gap-2.5">
                  <GarmentIcon itemName={item.itemName} size="sm" />
                  <div>
                    <p className="font-semibold text-slate-900 dark:text-slate-100">
                      {item.quantity}× {item.itemName}{' '}
                      <span className="text-xs font-normal text-slate-500 dark:text-slate-400">
                        ({item.serviceType})
                      </span>
                    </p>
                    {item.itemNotes && (
                      <p className="text-xs text-amber-700 dark:text-amber-400 mt-0.5">
                        Note: {item.itemNotes}
                      </p>
                    )}
                  </div>
                </div>
                <span className="font-semibold text-slate-900 dark:text-slate-100">
                  ₹{item.unitPrice * item.quantity}
                </span>
              </div>
            ))}
          </div>
        </div>

        <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/70 space-y-1.5 text-sm">
          <div className="flex justify-between text-slate-600 dark:text-slate-300">
            <span>Total Bill</span>
            <span className="font-semibold text-slate-900 dark:text-slate-100">
              ₹{order.totalAmount}
            </span>
          </div>
          <div className="flex justify-between text-slate-600 dark:text-slate-300">
            <span>Advance / Paid</span>
            <span className="font-semibold text-emerald-700 dark:text-emerald-400">
              ₹{order.paidAmount}
            </span>
          </div>
          <div className="flex justify-between pt-2 border-t border-slate-200 dark:border-slate-700 font-bold text-base text-slate-900 dark:text-slate-100">
            <span>Balance Due</span>
            <span
              className={
                due > 0
                  ? 'text-amber-700 dark:text-amber-400'
                  : 'text-emerald-700 dark:text-emerald-400'
              }
            >
              ₹{due}
            </span>
          </div>
        </div>

        {upiLink ? (
          <div className="space-y-2 text-center">
            <a
              href={upiLink}
              className="w-full min-h-[46px] py-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-sm flex items-center justify-center gap-2 shadow-sm"
            >
              Pay ₹{due} via UPI App <ExternalLink className="w-4 h-4" />
            </a>
            <p className="text-[11px] text-slate-400">
              UPI ID: {upiVpa} · Show payment confirmation at counter pickup
            </p>
          </div>
        ) : due === 0 ? (
          <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/70 text-emerald-800 dark:text-emerald-300 text-xs font-semibold flex items-center justify-center gap-1.5">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" /> Paid in Full
          </div>
        ) : (
          <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/70 text-amber-800 dark:text-amber-300 text-xs font-medium flex items-center justify-center gap-1.5">
            <Clock className="w-4 h-4 text-amber-600 dark:text-amber-400" /> Pay ₹{due} at store pickup
          </div>
        )}
      </div>
    </div>
  );
};
