import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  Loader2,
  MapPin,
  Navigation,
  Phone,
  QrCode,
  ShieldCheck,
} from 'lucide-react';
import { apiFetch } from '../../lib/apiClient';
import { UpiQrCode } from '../../components/UpiQrCode';
import {
  formatShortDate,
  formatSlotWindow,
} from '../../components/DoorstepTrackingTimeline';
import { StopProgressBar } from './StopProgressBar';
import { CollectionProofInput } from './CollectionProofInput';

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
    proofPhotoKey?: string | null;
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
    publicToken?: string;
    status: string;
    totalAmount: number;
    paidAmount: number;
    paymentStatus: string;
    paymentMode?: string | null;
    notes: string | null;
    customer: {
      name: string;
      phone: string;
    };
    items: Array<{
      id?: string;
      quantity?: number;
      unitPrice?: number;
      service?: { itemName?: string; serviceType?: string } | null;
    }>;
  };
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
  const [confirmKind, setConfirmKind] = useState<
    'PICKUP_ONLY' | 'DROP_UPI' | 'DROP_CASH' | 'DROP_PREPAID' | null
  >(null);
  const [showQr, setShowQr] = useState(false);
  const [collectionNote, setCollectionNote] = useState('');
  const [collectionPhotoUrl, setCollectionPhotoUrl] = useState<string | null>(null);

  const loadStop = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch(
        `/api/v1/public/rider-stop/${encodeURIComponent(token)}`,
        { suppress401Log: true, bypassCache: true },
      );
      const payload = res as StopPayload;
      setData(payload);
      if (payload?.task?.proofPhotoKey) {
        setCollectionPhotoUrl((prev) => prev ?? payload.task.proofPhotoKey ?? null);
      }
    } catch (err: any) {
      setError(err?.message || 'This delivery stop link is invalid or has expired.');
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

  const handleComplete = async (mode?: 'UPI' | 'CASH') => {
    setBusy(true);
    setError(null);
    try {
      const payload: Record<string, any> = {};
      if (mode) payload.mode = mode;
      if (collectionNote.trim()) payload.notes = collectionNote.trim();
      if (collectionPhotoUrl) payload.proofPhotoUrl = collectionPhotoUrl;

      await apiFetch(
        `/api/v1/public/rider-stop/${encodeURIComponent(token)}/deliver`,
        {
          method: 'PATCH',
          suppress401Log: true,
          body: JSON.stringify(payload),
        },
      );
      setConfirmKind(null);
      setShowQr(false);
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
        <p className="text-xs text-slate-500">Loading delivery stop...</p>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center p-4">
        <div className="max-w-sm w-full bg-white rounded-2xl border border-slate-200 p-6 text-center space-y-3 shadow-xs">
          <div className="w-10 h-10 rounded-xl bg-amber-50 border border-amber-200 text-amber-600 flex items-center justify-center mx-auto">
            <AlertTriangle className="w-5 h-5" />
          </div>
          <h1 className="text-sm font-bold text-slate-900">Stop Link Unavailable</h1>
          <p className="text-xs text-slate-500 leading-relaxed">{error}</p>
        </div>
      </div>
    );
  }

  const { task, store, order } = data;
  const isDrop = task.type === 'DROP';
  const isCompleted = task.status === 'COMPLETED';
  const isEnRoute = task.status === 'EN_ROUTE';
  const balanceDue = Math.max(0, Number(order.totalAmount || 0) - Number(order.paidAmount || 0));
  const totalPieces = order.items.reduce((s, it) => s + Number(it.quantity || 1), 0);
  const slotLabel = [
    formatShortDate(task.slotDate),
    formatSlotWindow(task.slotWindow, true),
  ]
    .filter(Boolean)
    .join(' · ');
  const prepaidMode: 'UPI' | 'CASH' =
    String(order.paymentMode || '').toUpperCase() === 'CASH' ? 'CASH' : 'UPI';
  const mapsUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
    `${task.addressLine}, ${task.pincode}`,
  )}`;

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-slate-900 px-3 sm:px-4 py-4 sm:py-5">
      <div className="max-w-md mx-auto space-y-3">
        {/* Compact Store Header */}
        <div className="bg-white rounded-xl border border-slate-200/80 px-3.5 py-2.5 shadow-2xs flex items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <img
              src="/favicon.svg"
              alt="VastraDesk"
              className="w-7 h-7 object-contain shrink-0 select-none"
            />
            <div className="min-w-0">
              <p className="text-xs font-bold text-slate-900 truncate">{store.name}</p>
              <p className="text-[11px] text-slate-500 inline-flex items-center gap-1">
                <ShieldCheck className="w-3 h-3 text-emerald-600" />
                <span>Single-Stop Pass</span>
              </p>
            </div>
          </div>
          {store.phone && (
            <a
              href={`tel:+91${store.phone.replace(/\D/g, '').slice(-10)}`}
              className="px-2.5 py-1.5 rounded-lg bg-slate-50 hover:bg-slate-100 border border-slate-200/80 text-slate-700 text-xs font-semibold shrink-0 transition"
            >
              Call Store
            </a>
          )}
        </div>

        {error && (
          <div className="px-3 py-2.5 rounded-xl bg-rose-50 border border-rose-200 text-xs font-medium text-rose-700">
            {error}
          </div>
        )}

        {/* Minimalist Stop Card */}
        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-2xs overflow-hidden">
          <div
            className={`h-1 w-full ${
              isCompleted
                ? 'bg-emerald-500'
                : isEnRoute
                  ? 'bg-[#4F46E5]'
                  : isDrop
                    ? 'bg-emerald-500'
                    : 'bg-indigo-300'
            }`}
          />

          <div className="p-4 space-y-3.5">
            {/* Top Row */}
            <div className="flex items-center justify-between gap-2">
              <span
                className={`px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider border tabular-nums ${
                  isDrop
                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                    : 'bg-[#EEF2FF] text-[#4338CA] border-[#C7D2FE]'
                }`}
              >
                {task.type} · {order.orderNumber}
              </span>

              {isCompleted ? (
                <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-[10px] font-bold">
                  ✓ Completed
                </span>
              ) : isEnRoute ? (
                <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-[#EEF2FF] text-[#4338CA] text-[10px] font-bold">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#4F46E5] animate-pulse" />
                  On the Way
                </span>
              ) : (
                <span className="text-[11px] font-medium text-slate-500 tabular-nums">
                  {slotLabel || task.slotWindow}
                </span>
              )}
            </div>

            <StopProgressBar type={task.type} status={task.status} />

            {/* Customer, Address & Quick Contact */}
            <div className="pt-3 border-t border-slate-100 space-y-2.5">
              <div>
                <h1 className="text-sm font-bold text-slate-900 leading-snug">
                  {order.customer.name}
                </h1>
                <p className="text-xs text-slate-500 mt-0.5 leading-snug">
                  {task.addressLine}, {task.pincode}
                </p>
                {task.notes && (
                  <p className="text-[11px] text-slate-500 italic mt-1">{task.notes}</p>
                )}
              </div>

              {!isCompleted && (
                <div className="grid grid-cols-2 gap-2">
                  <a
                    href={`tel:+91${order.customer.phone.replace(/\D/g, '').slice(-10)}`}
                    className="inline-flex items-center justify-center gap-1.5 py-2 rounded-xl bg-slate-50 hover:bg-slate-100 border border-slate-200/80 text-slate-700 text-xs font-semibold transition"
                  >
                    <Phone className="w-3.5 h-3.5 text-[#4F46E5]" />
                    <span>Call</span>
                  </a>
                  <a
                    href={mapsUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center justify-center gap-1.5 py-2 rounded-xl bg-slate-50 hover:bg-slate-100 border border-slate-200/80 text-slate-700 text-xs font-semibold transition"
                  >
                    <MapPin className="w-3.5 h-3.5 text-[#4F46E5]" />
                    <span>Maps</span>
                  </a>
                </div>
              )}
            </div>

            {/* Drop Bill Summary */}
            {isDrop && (
              <div className="pt-3 border-t border-slate-100 space-y-1.5 text-xs tabular-nums">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="text-slate-500 font-medium">
                      {totalPieces} {totalPieces === 1 ? 'item' : 'items'}
                    </span>
                    {order.publicToken && (
                      <a
                        href={`/track/${encodeURIComponent(order.publicToken)}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-[#4F46E5] hover:underline"
                      >
                        <span>View Bill</span>
                        <ExternalLink className="w-2.5 h-2.5" />
                      </a>
                    )}
                  </div>

                  {balanceDue > 0 && !isCompleted ? (
                    <span className="px-2 py-0.5 rounded-md bg-amber-50 border border-amber-200/80 text-amber-800 text-xs font-bold">
                      Collect ₹{balanceDue.toFixed(0)}
                    </span>
                  ) : (
                    <span className="px-2 py-0.5 rounded-md bg-emerald-50 border border-emerald-200 text-emerald-700 text-[11px] font-bold">
                      Paid
                    </span>
                  )}
                </div>

                {order.items.length > 0 && (
                  <div className="space-y-0.5 text-[11px] text-slate-600">
                    {order.items.slice(0, 4).map((it, idx) => (
                      <div key={it.id || idx} className="flex items-center justify-between gap-2">
                        <span className="truncate">
                          {Number(it.quantity || 1)}×{' '}
                          {String(it.service?.itemName || 'Garment').replace(
                            /^\[ARCHIVED\]\s*/,
                            '',
                          )}
                          {it.service?.serviceType ? ` · ${it.service.serviceType}` : ''}
                        </span>
                        <span className="shrink-0 font-medium text-slate-700">
                          ₹{Math.round(Number(it.unitPrice || 0) * Number(it.quantity || 1))}
                        </span>
                      </div>
                    ))}
                    {order.items.length > 4 && (
                      <p className="text-[10px] text-slate-400">
                        +{order.items.length - 4} more item(s)
                      </p>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* Primary Action or Completed State */}
            <div className="pt-3 border-t border-slate-100">
              {isCompleted ? (
                <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-center space-y-2">
                  <CheckCircle2 className="w-8 h-8 text-emerald-600 mx-auto" />
                  <p className="text-sm font-bold text-emerald-950">
                    {isDrop ? 'Delivery Completed' : 'Laundry Collected'}
                  </p>
                  <p className="text-xs text-emerald-800">
                    {isDrop && task.collectedMode
                      ? `Settled via ${task.collectedMode} · Receipt sent to customer.`
                      : 'Store and customer have been updated automatically.'}
                  </p>
                  {task.proofPhotoKey && (
                    <a
                      href={task.proofPhotoKey}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-2 px-2.5 py-1.5 rounded-lg bg-white border border-emerald-200 text-[11px] font-semibold text-emerald-800 hover:bg-emerald-50/70 transition"
                    >
                      <img
                        src={task.proofPhotoKey}
                        alt="Pickup proof"
                        className="w-6 h-6 rounded object-cover"
                      />
                      <span>View Proof Photo</span>
                    </a>
                  )}
                </div>
              ) : !isEnRoute ? (
                <div className="space-y-1.5">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleEnRoute()}
                    className="w-full py-2.5 rounded-xl bg-[#4F46E5] hover:bg-[#4338CA] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 shadow-xs disabled:opacity-60 transition"
                  >
                    <Navigation className="w-3.5 h-3.5" />
                    <span>{isDrop ? 'Start Delivery' : 'Start Pickup'}</span>
                  </button>
                  <p className="text-[11px] text-slate-400 text-center">
                    Notifies customer on WhatsApp that you&apos;re on the way
                  </p>
                </div>
              ) : isDrop ? (
                <div className="space-y-2.5">
                  {balanceDue > 0 && (
                    <div className="space-y-2">
                      <button
                        type="button"
                        onClick={() => setShowQr((v) => !v)}
                        className={`w-full py-2 rounded-xl border text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition ${
                          showQr
                            ? 'bg-[#EEF2FF] border-[#C7D2FE] text-[#4338CA]'
                            : 'bg-white border-slate-200 hover:border-indigo-200 text-[#4338CA]'
                        }`}
                      >
                        <QrCode className="w-3.5 h-3.5" />
                        <span>
                          {showQr
                            ? 'Hide Store UPI QR'
                            : `Show Store UPI QR (₹${balanceDue.toFixed(0)})`}
                        </span>
                      </button>

                      {showQr && (
                        <UpiQrCode
                          upiId={store.upiVpa || ''}
                          payeeName={store.name || 'VastraDesk Store'}
                          amount={balanceDue}
                          orderNumber={order.orderNumber}
                          compact
                          showPayAppButton={false}
                        />
                      )}
                    </div>
                  )}

                  {confirmKind ? (
                    <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 space-y-2">
                      <p className="text-xs font-semibold text-emerald-950 text-center">
                        {confirmKind === 'DROP_PREPAID'
                          ? 'Confirm garments handed over to customer?'
                          : `Confirm ₹${balanceDue.toFixed(0)} received via ${
                              confirmKind === 'DROP_UPI' ? 'UPI' : 'Cash'
                            }?`}
                      </p>
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => setConfirmKind(null)}
                          className="py-2 rounded-lg bg-white border border-slate-200 text-slate-700 text-xs font-semibold"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            void handleComplete(
                              confirmKind === 'DROP_PREPAID'
                                ? prepaidMode
                                : confirmKind === 'DROP_UPI'
                                  ? 'UPI'
                                  : 'CASH',
                            )
                          }
                          className="py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold disabled:opacity-60"
                        >
                          Confirm Delivered
                        </button>
                      </div>
                    </div>
                  ) : balanceDue > 0 ? (
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => setConfirmKind('DROP_UPI')}
                        className="py-2.5 rounded-xl bg-[#4F46E5] hover:bg-[#4338CA] text-white text-xs font-bold disabled:opacity-60 transition tabular-nums"
                      >
                        Paid UPI · ₹{balanceDue.toFixed(0)}
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => setConfirmKind('DROP_CASH')}
                        className="py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold disabled:opacity-60 transition tabular-nums"
                      >
                        Paid Cash · ₹{balanceDue.toFixed(0)}
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => setConfirmKind('DROP_PREPAID')}
                      className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 disabled:opacity-60 transition"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Mark Delivered (Already Paid)</span>
                    </button>
                  )}
                </div>
              ) : (
                <div className="space-y-2.5">
                  <CollectionProofInput
                    uploadEndpoint={`/api/v1/public/rider-stop/${encodeURIComponent(token)}/proof-photo`}
                    note={collectionNote}
                    onNoteChange={setCollectionNote}
                    photoUrl={collectionPhotoUrl}
                    onPhotoUrlChange={setCollectionPhotoUrl}
                    disabled={busy}
                  />

                  {confirmKind === 'PICKUP_ONLY' ? (
                    <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 space-y-2">
                      <p className="text-xs font-semibold text-emerald-950 text-center">
                        Confirm laundry bag collected from customer?
                      </p>
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => setConfirmKind(null)}
                          className="py-2 rounded-lg bg-white border border-slate-200 text-slate-700 text-xs font-semibold"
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
                      className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 shadow-xs disabled:opacity-60 transition"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Mark Laundry Collected</span>
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
