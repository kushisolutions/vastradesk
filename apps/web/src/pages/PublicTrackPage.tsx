import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Sparkles,
  CheckCircle2,
  MapPin,
  Phone,
  Loader2,
  Printer,
} from 'lucide-react';
import { apiFetch } from '../lib/apiClient';
import { OrderStepper } from '../components/OrderStepper';
import { UpiQrCode } from '../components/UpiQrCode';

interface PublicTrackPageProps {
  token?: string;
  onNavigate?: (path: string) => void;
}

export const PublicTrackPage: React.FC<PublicTrackPageProps> = ({ token, onNavigate }) => {
  const resolvedToken =
    token || window.location.pathname.replace(/^\/track\//, '').split('/')[0];

  const [data, setData] = useState<any | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isStaffLoggedIn, setIsStaffLoggedIn] = useState(false);

  useEffect(() => {
    apiFetch('/api/v1/auth/me')
      .then((res) => setIsStaffLoggedIn(Boolean(res?.user)))
      .catch(() => setIsStaffLoggedIn(false));
  }, []);

  useEffect(() => {
    if (!resolvedToken) return;
    setLoading(true);
    apiFetch(`/api/v1/public/track/${resolvedToken}`)
      .then((res) => setData(res))
      .catch((err: any) => setError(err?.message || 'Receipt not found.'))
      .finally(() => setLoading(false));
  }, [resolvedToken]);

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex flex-col items-center justify-center gap-3 p-4">
        <Loader2 className="w-7 h-7 animate-spin text-indigo-600" />
        <p className="text-xs font-semibold text-slate-500">Loading digital receipt...</p>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex items-center justify-center p-4">
        <div className="max-w-md w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-8 text-center space-y-3">
          <p className="text-base font-bold text-slate-900 dark:text-white">
            Receipt Not Available
          </p>
          <p className="text-xs text-slate-500">{error}</p>
        </div>
      </div>
    );
  }

  const { order, customer, tenant, items } = data;
  const dueAmount = Math.max(0, Number(order.totalAmount) - Number(order.paidAmount));

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 py-6 px-4">
      <div className="max-w-xl mx-auto space-y-4">
        <div className="flex items-center justify-between">
          {isStaffLoggedIn ? (
            <a
              href="/orders"
              onClick={(e) => {
                if (onNavigate) {
                  e.preventDefault();
                  onNavigate('/orders');
                }
              }}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:text-indigo-600"
            >
              <ArrowLeft className="w-4 h-4" />
              Back to Store Dashboard
            </a>
          ) : (
            <span className="text-xs font-semibold text-slate-400">
              Official Digital Receipt
            </span>
          )}

          <button
            type="button"
            onClick={() => window.print()}
            className="px-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 shadow-sm"
          >
            <Printer className="w-3.5 h-3.5" />
            Print / Save PDF
          </button>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-3xl p-6 sm:p-7 shadow-sm space-y-6">
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-indigo-600 to-violet-600 text-white flex items-center justify-center shrink-0">
                <Sparkles className="w-5 h-5" />
              </div>
              <div>
                <h1 className="text-lg font-extrabold text-slate-900 dark:text-white">
                  {tenant.name}
                </h1>
                <p className="text-xs text-slate-500">Customer Digital Receipt</p>
              </div>
            </div>

            <div className="text-right">
              <p className="text-base font-extrabold text-indigo-600 dark:text-indigo-400">
                {order.orderNumber}
              </p>
              <p className="text-xs text-slate-400">
                Due {new Date(order.expectedDeliveryAt).toLocaleDateString('en-IN')}
              </p>
            </div>
          </div>

          <div className="p-4 rounded-2xl bg-slate-50/80 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-800">
            <OrderStepper status={order.status} rackLocation={order.rackLocation} />
          </div>

          <div className="space-y-3">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Garments for {customer.name}
            </p>

            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {items.map((item: any) => {
                const garmentName = (
                  item.service?.itemName ||
                  item.service?.name ||
                  'Garment'
                ).replace(/^\[ARCHIVED\]\s*/, '');
                return (
                  <div key={item.id} className="py-3 flex items-center justify-between gap-3">
                    <div>
                      <p className="text-sm font-bold text-slate-900 dark:text-white">
                        {item.quantity} × {garmentName}
                      </p>
                      <p className="text-xs text-slate-500">
                        {item.service?.serviceType || item.service?.category} · ₹{item.unitPrice} per item
                      </p>
                    </div>
                    <p className="text-sm font-extrabold text-slate-900 dark:text-white">
                      ₹{item.lineTotal}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/70 space-y-2 text-sm">
            <div className="flex justify-between text-slate-600 dark:text-slate-300">
              <span>Total Bill</span>
              <span className="font-bold text-slate-900 dark:text-white">
                ₹{order.totalAmount}
              </span>
            </div>
            <div className="flex justify-between text-slate-600 dark:text-slate-300">
              <span>Advance / Paid</span>
              <span className="font-bold text-emerald-600">₹{order.paidAmount}</span>
            </div>
            <div className="pt-2 border-t border-slate-200 dark:border-slate-700 flex justify-between text-base font-extrabold">
              <span className="text-slate-900 dark:text-white">Balance Due</span>
              <span className={dueAmount > 0 ? 'text-amber-600' : 'text-emerald-600'}>
                ₹{dueAmount}
              </span>
            </div>
          </div>

          {dueAmount > 0 && order.status !== 'CANCELLED' ? (
            <UpiQrCode
              upiId={tenant.upiId}
              payeeName={tenant.name}
              amount={dueAmount}
              orderNumber={order.orderNumber}
            />
          ) : (
            <div className="p-4 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 text-xs font-bold flex items-center justify-center gap-2">
              <CheckCircle2 className="w-4 h-4" />
              Bill Paid in Full · Thank you for choosing {tenant.name}
            </div>
          )}

          {(tenant.phone || tenant.address) && (
            <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
              {tenant.address && (
                <span className="inline-flex items-center gap-1">
                  <MapPin className="w-3.5 h-3.5" />
                  {tenant.address}
                </span>
              )}
              {tenant.phone && (
                <a href={`tel:${tenant.phone}`} className="inline-flex items-center gap-1">
                  <Phone className="w-3.5 h-3.5" />
                  {tenant.phone}
                </a>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};