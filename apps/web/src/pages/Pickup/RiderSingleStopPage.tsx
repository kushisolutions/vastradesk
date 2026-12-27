import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardEdit,
  Loader2,
  MapPin,
  Navigation,
  Phone,
  ShieldCheck,
  Store,
} from 'lucide-react';
import { apiFetch } from '../../lib/apiClient';
import {
  PickupOrderItemsModal,
  type DispatchCatalogItem,
  type ExistingOrderLine,
} from './PickupOrderItemsModal';
import { StopProgressBar } from './StopProgressBar';

interface StopPayload {
  task: {
    id: string;
    type: 'PICKUP' | 'DROP';
    status: 'PENDING' | 'ASSIGNED' | 'EN_ROUTE' | 'COMPLETED' | 'FAILED';
    addressLine: string;
    pincode: string;
    slotDate: string;
    slotWindow: string;
    collectedMode: string | null;
    notes: string | null;
  };
  store: {
    name: string;
    storeCode: string;
    phone: string;
    address: string | null;
    upiVpa: string | null;
  };
  order: {
    id: string;
    orderNumber: string;
    status: string;
    totalAmount: number;
    paidAmount: number;
    paymentStatus: string;
    notes: string | null;
    customer: {
      name: string;
      phone: string;
    };
    items: ExistingOrderLine[];
  };
  catalog: DispatchCatalogItem[];
  expiresAt: string;
}

interface RiderSingleStopPageProps {
  token: string;
}

export const RiderSingleStopPage: React.FC<RiderSingleStopPageProps> = ({ token }) => {
  const [data, setData] = useState<StopPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [itemModalOpen, setItemModalOpen] = useState(false);
  const [confirmKind, setConfirmKind] = useState<
    'PICKUP_ONLY' | 'DROP_UPI' | 'DROP_CASH' | null
  >(null);

  const loadStop = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch(
        `/api/v1/public/rider-stop/${encodeURIComponent(token)}`,
        { suppress401Log: true, bypassCache: true },
      );
      setData(res as StopPayload);
    } catch (err: any) {
      setError(
        err?.message || 'This delivery stop link is invalid or has expired.',
      );
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    void loadStop();
  }, [loadStop]);

  const handleEnRoute = async () => {
    setBusy(true);
    setError(null);
    try {
      await apiFetch(
        `/api/v1/public/rider-stop/${encodeURIComponent(token)}/en-route`,
        { method: 'PATCH', suppress401Log: true },
      );
      await loadStop();
    } catch (err: any) {
      setError(err?.message || 'Could not update trip status.');
    } finally {
      setBusy(false);
    }
  };

  const handleComplete = async (
    mode?: 'UPI' | 'CASH',
    itemsPayload?: {
      items: Array<{
        serviceId: string;
        quantity: number;
        weightKg?: number;
        unitPrice: number;
        pricingUnit: 'PIECE' | 'KG';
      }>;
      notes?: string;
    },
  ) => {
    setBusy(true);
    setError(null);
    try {
      await apiFetch(
        `/api/v1/public/rider-stop/${encodeURIComponent(token)}/deliver`,
        {
          method: 'PATCH',
          suppress401Log: true,
          body: JSON.stringify({
            ...(mode ? { mode } : {}),
            ...(itemsPayload?.items ? { items: itemsPayload.items } : {}),
            ...(itemsPayload?.notes ? { notes: itemsPayload.notes } : {}),
          }),
        },
      );
      setItemModalOpen(false);
      setConfirmKind(null);
      await loadStop();
    } catch (err: any) {
      setError(err?.message || 'Could not complete this stop.');
    } finally {
      setBusy(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] flex flex-col items-center justify-center gap-2 p-4">
        <Loader2 className="w-6 h-6 animate-spin text-[#4F46E5]" />
        <p className="text-xs font-medium text-slate-500">Loading delivery stop...</p>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center p-4">
        <div className="max-w-sm w-full bg-white rounded-3xl border border-slate-200 p-6 text-center space-y-3 shadow-xs">
          <div className="w-11 h-11 rounded-2xl bg-amber-50 border border-amber-200 text-amber-600 flex items-center justify-center mx-auto">
            <AlertTriangle className="w-5 h-5" />
          </div>
          <h1 className="text-base font-extrabold text-slate-900">Stop Link Unavailable</h1>
          <p className="text-xs text-slate-600 leading-relaxed">{error}</p>
        </div>
      </div>
    );
  }

  const { task, store, order, catalog } = data;
  const isDrop = task.type === 'DROP';
  const isCompleted = task.status === 'COMPLETED';
  const isEnRoute = task.status === 'EN_ROUTE';
  const balanceDue = Math.max(0, Number(order.totalAmount || 0) - Number(order.paidAmount || 0));
  const mapsUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
    `${task.addressLine}, ${task.pincode}`,
  )}`;

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-slate-900 px-4 py-6">
      <div className="max-w-md mx-auto space-y-4">
        {/* Store Header */}
        <div className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-2xs flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-9 h-9 rounded-xl bg-[#EEF2FF] text-[#4F46E5] flex items-center justify-center shrink-0">
              <Store className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <p className="text-sm font-extrabold text-slate-900 truncate">{store.name}</p>
              <p className="text-[11px] text-slate-500 inline-flex items-center gap-1">
                <ShieldCheck className="w-3 h-3 text-emerald-600" />
                <span>Verified Single-Stop Pass</span>
              </p>
            </div>
          </div>
          {store.phone && (
            <a
              href={`tel:+91${store.phone.replace(/\D/g, '').slice(-10)}`}
              className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold shrink-0"
            >
              Call Store
            </a>
          )}
        </div>

        {error && (
          <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-700">
            {error}
          </div>
        )}

        {/* Stop Card */}
        <div className="bg-white rounded-3xl border border-slate-200/80 p-5 shadow-2xs space-y-4">
          <div className="flex items-center justify-between gap-2">
            <span
              className={`px-2.5 py-1 rounded-md text-[10px] font-bold uppercase tracking-wider border tabular-nums ${
                isDrop
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                  : 'bg-[#EEF2FF] text-[#4338CA] border-[#C7D2FE]'
              }`}
            >
              {task.type} · {order.orderNumber}
            </span>
            <span
              className={`text-[11px] font-bold ${
                isCompleted
                  ? 'text-emerald-600'
                  : isEnRoute
                    ? 'text-amber-600'
                    : 'text-slate-500'
              }`}
            >
              {isCompleted ? '✓ Completed' : isEnRoute ? '● On the Way' : task.slotWindow}
            </span>
          </div>

          <StopProgressBar type={task.type} status={task.status} />

          <div>
            <h1 className="text-lg font-extrabold text-slate-900">{order.customer.name}</h1>
            <p className="text-xs text-slate-600 mt-1 leading-relaxed">
              {task.addressLine}, {task.pincode}
            </p>
            {task.notes && (
              <p className="text-xs text-slate-500 italic mt-1">{task.notes}</p>
            )}
          </div>

          {isDrop && (
            <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200/80 flex items-center justify-between text-xs tabular-nums">
              <span className="text-slate-600">
                {order.items.reduce((s, it) => s + Number(it.quantity || 1), 0)} item(s)
              </span>
              <span className="text-sm font-extrabold text-slate-900">
                Collect: ₹{balanceDue.toFixed(0)}
              </span>
            </div>
          )}

          {isCompleted ? (
            <div className="p-5 rounded-2xl bg-emerald-50 border border-emerald-200 text-center space-y-1.5">
              <CheckCircle2 className="w-9 h-9 text-emerald-600 mx-auto" />
              <p className="text-sm font-extrabold text-emerald-950">
                {isDrop ? 'Delivery Completed!' : 'Laundry Collected!'}
              </p>
              <p className="text-xs text-emerald-800">
                {isDrop && task.collectedMode
                  ? `Payment recorded via ${task.collectedMode}. Customer receipt has been sent.`
                  : 'Store and customer have been updated automatically.'}
              </p>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-2 gap-2">
                <a
                  href={`tel:+91${order.customer.phone.replace(/\D/g, '').slice(-10)}`}
                  className="inline-flex items-center justify-center gap-1.5 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200/80 text-slate-800 text-xs font-bold transition"
                >
                  <Phone className="w-3.5 h-3.5 text-[#4F46E5]" />
                  <span>Call Customer</span>
                </a>
                <a
                  href={mapsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center gap-1.5 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200/80 text-slate-800 text-xs font-bold transition"
                >
                  <MapPin className="w-3.5 h-3.5 text-[#4F46E5]" />
                  <span>Open Maps</span>
                </a>
              </div>

              {!isEnRoute ? (
                <div className="space-y-1.5 pt-1">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleEnRoute()}
                    className="w-full py-3 rounded-xl bg-[#4F46E5] hover:bg-[#4338CA] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 shadow-xs disabled:opacity-60 transition"
                  >
                    <Navigation className="w-3.5 h-3.5" />
                    <span>
                      {isDrop
                        ? 'Start Delivery Trip (Notify Customer)'
                        : 'Start Pickup Trip (Notify Customer)'}
                    </span>
                  </button>
                  <p className="text-[11px] text-slate-400 text-center">
                    {isDrop
                      ? 'Start trip first to unlock payment & delivery completion.'
                      : 'Start trip first to unlock laundry collection.'}
                  </p>
                </div>
              ) : isDrop ? (
                <div className="pt-1">
                  {confirmKind ? (
                    <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 space-y-2">
                      <p className="text-xs font-bold text-emerald-950 text-center">
                        Confirm ₹{balanceDue.toFixed(0)} received via{' '}
                        {confirmKind === 'DROP_UPI' ? 'UPI' : 'Cash'}?
                      </p>
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => setConfirmKind(null)}
                          className="py-2 rounded-lg bg-white border border-slate-200 text-slate-700 text-xs font-bold"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            void handleComplete(
                              confirmKind === 'DROP_UPI' ? 'UPI' : 'CASH',
                            )
                          }
                          className="py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold disabled:opacity-60"
                        >
                          Confirm Delivered
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => setConfirmKind('DROP_UPI')}
                        className="py-3 rounded-xl bg-[#4F46E5] hover:bg-[#4338CA] text-white text-xs font-bold disabled:opacity-60 transition"
                      >
                        Paid via UPI
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => setConfirmKind('DROP_CASH')}
                        className="py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold disabled:opacity-60 transition"
                      >
                        Paid via Cash
                      </button>
                    </div>
                  )}
                </div>
              ) : (
                <div className="space-y-2 pt-1">
                  {catalog.length > 0 && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => setItemModalOpen(true)}
                      className="w-full py-3 rounded-xl bg-[#4F46E5] hover:bg-[#4338CA] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 disabled:opacity-60 transition"
                    >
                      <ClipboardEdit className="w-3.5 h-3.5" />
                      <span>Collect &amp; Add Items Now</span>
                    </button>
                  )}

                  {confirmKind === 'PICKUP_ONLY' ? (
                    <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 space-y-2">
                      <p className="text-xs font-bold text-amber-950 text-center">
                        Confirm laundry bag collected from customer?
                      </p>
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => setConfirmKind(null)}
                          className="py-2 rounded-lg bg-white border border-slate-200 text-slate-700 text-xs font-bold"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleComplete()}
                          className="py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold disabled:opacity-60"
                        >
                          Confirm Collected
                        </button>
                      </div>
                    </div>
                  ) : (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => setConfirmKind('PICKUP_ONLY')}
                      className="w-full py-2.5 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-slate-800 text-xs font-bold disabled:opacity-60 transition"
                    >
                      Mark Laundry Collected (Count at Store)
                    </button>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      </div>

      <PickupOrderItemsModal
        open={itemModalOpen}
        orderNumber={order.orderNumber}
        customerName={order.customer.name}
        initialItems={order.items}
        initialNotes={order.notes}
        preloadedCatalog={catalog}
        submitLabel="Mark Collected & Send Bill"
        submitting={busy}
        onClose={() => setItemModalOpen(false)}
        onSubmit={async (payload) => {
          await handleComplete(undefined, payload);
        }}
      />
    </div>
  );
};
