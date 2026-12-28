import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  ExternalLink,
  LogOut,
  MapPin,
  Navigation,
  Phone,
  QrCode,
  RefreshCw,
} from 'lucide-react';
import { apiFetch } from '../../lib/apiClient';
import { UpiQrCode } from '../../components/UpiQrCode';
import { StopProgressBar } from './StopProgressBar';
import { CollectionProofInput } from './CollectionProofInput';

interface RiderTask {
  id: string;
  type: 'PICKUP' | 'DROP';
  status: 'PENDING' | 'ASSIGNED' | 'EN_ROUTE' | 'COMPLETED' | 'FAILED';
  addressLine: string;
  pincode: string;
  slotDate: string;
  slotWindow: string;
  notes?: string | null;
  proofPhotoKey?: string | null;
  tenant?: {
    name?: string | null;
    upiVpa?: string | null;
  };
  order: {
    id: string;
    orderNumber: string;
    publicToken?: string;
    status?: string;
    totalAmount: string | number;
    paidAmount?: string | number;
    paymentStatus: string;
    notes?: string | null;
    items?: Array<{
      id?: string;
      quantity?: number;
      unitPrice?: string | number;
      service?: { itemName?: string; serviceType?: string } | null;
    }>;
    customer: {
      name: string;
      phone: string;
    };
  };
}

interface RiderRunSheetPageProps {
  apiBaseUrl?: string;
  isDeliveryPartnerOnly?: boolean;
  userName?: string;
  storeName?: string;
  onLogout?: () => void;
}

export const RiderRunSheetPage: React.FC<RiderRunSheetPageProps> = ({
  isDeliveryPartnerOnly = false,
  userName,
  storeName,
  onLogout,
}) => {
  const [tasks, setTasks] = useState<RiderTask[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirmAction, setConfirmAction] = useState<{
    taskId: string;
    kind: 'PICKUP_ONLY' | 'DROP_UPI' | 'DROP_CASH';
  } | null>(null);
  const [openQrTaskId, setOpenQrTaskId] = useState<string | null>(null);
  const [collectionNotes, setCollectionNotes] = useState<Record<string, string>>({});
  const [collectionPhotos, setCollectionPhotos] = useState<Record<string, string | null>>({});
  const hasLoadedRef = useRef(false);
  const inFlightRef = useRef(false);

  const loadTasks = useCallback(async (opts?: { silent?: boolean }) => {
    if (inFlightRef.current) return;
    inFlightRef.current = true;
    if (!hasLoadedRef.current && !opts?.silent) {
      setLoading(true);
    } else {
      setRefreshing(true);
    }
    setError(null);
    try {
      const data = await apiFetch('/api/v1/dispatch/tasks', {
        suppress401Log: true,
        bypassCache: true,
      });
      const list: RiderTask[] = Array.isArray(data) ? data : [];
      const activeList = list.filter(
        (t) =>
          t.status !== 'COMPLETED' &&
          t.status !== 'FAILED' &&
          t.order?.status !== 'DELIVERED' &&
          t.order?.status !== 'CANCELLED',
      );
      setTasks(activeList);
      setCollectionPhotos((prev) => {
        const next = { ...prev };
        for (const t of activeList) {
          if (t.proofPhotoKey && next[t.id] === undefined) {
            next[t.id] = t.proofPhotoKey;
          }
        }
        return next;
      });
      hasLoadedRef.current = true;
    } catch (err: any) {
      setError(err?.message || 'Failed to load tasks.');
    } finally {
      inFlightRef.current = false;
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void loadTasks();
  }, [loadTasks]);

  const markEnRoute = async (task: RiderTask) => {
    setBusyId(task.id);
    setError(null);
    try {
      await apiFetch(`/api/v1/dispatch/tasks/${encodeURIComponent(task.id)}/en-route`, {
        method: 'PATCH',
      });
      await loadTasks({ silent: true });
    } catch (err: any) {
      setError(err?.message || 'Could not start trip.');
    } finally {
      setBusyId(null);
    }
  };

  const markComplete = async (task: RiderTask, mode?: 'UPI' | 'CASH') => {
    setBusyId(task.id);
    setError(null);
    try {
      const note = (collectionNotes[task.id] || '').trim();
      const photoUrl = collectionPhotos[task.id] ?? task.proofPhotoKey ?? null;
      const payload: Record<string, any> = {};
      if (mode) payload.mode = mode;
      if (note) payload.notes = note;
      if (photoUrl) payload.proofPhotoUrl = photoUrl;

      await apiFetch(`/api/v1/dispatch/tasks/${encodeURIComponent(task.id)}/deliver`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      });
      setConfirmAction(null);
      setCollectionNotes((prev) => {
        const next = { ...prev };
        delete next[task.id];
        return next;
      });
      setCollectionPhotos((prev) => {
        const next = { ...prev };
        delete next[task.id];
        return next;
      });
      await loadTasks({ silent: true });
    } catch (err: any) {
      setError(err?.message || 'Update failed.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-slate-900 px-4 py-6">
      <div className="max-w-md mx-auto space-y-4">
        {isDeliveryPartnerOnly ? (
          <div className="flex items-center justify-between gap-2 bg-white rounded-2xl border border-slate-200/80 px-4 py-3 shadow-2xs">
            <div className="min-w-0">
              <p className="text-xs font-extrabold text-slate-900 truncate">
                {storeName || 'VastraDesk Store'}
              </p>
              <p className="text-[11px] text-slate-500 truncate">
                Delivery Partner{userName ? ` · ${userName}` : ''}
              </p>
            </div>
            {onLogout && (
              <button
                type="button"
                onClick={onLogout}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold text-rose-600 hover:bg-rose-50 transition shrink-0"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Sign Out</span>
              </button>
            )}
          </div>
        ) : (
          <a
            href="/dispatch"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-slate-900 transition"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Pickup &amp; Drop Dispatch</span>
          </a>
        )}

        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-xl font-extrabold text-slate-900 tracking-tight">
              Delivery Partner Run Sheet
            </h1>
            <p className="text-xs text-slate-500 tabular-nums">
              {tasks.length} pending stop{tasks.length === 1 ? '' : 's'}
            </p>
          </div>
          <button
            type="button"
            disabled={loading || refreshing}
            onClick={() => void loadTasks({ silent: true })}
            className="p-2.5 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 disabled:opacity-60 transition"
            aria-label="Refresh run sheet"
          >
            <RefreshCw className={`w-4 h-4 ${loading || refreshing ? 'animate-spin' : ''}`} />
          </button>
        </div>

        {error && (
          <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-700">
            {error}
          </div>
        )}

        {loading ? (
          <div className="space-y-3">
            {[1, 2].map((n) => (
              <div
                key={n}
                className="bg-white rounded-2xl border border-slate-200/80 p-4 animate-pulse space-y-3"
              >
                <div className="h-4 w-32 bg-slate-200 rounded" />
                <div className="h-4 w-44 bg-slate-100 rounded" />
                <div className="h-9 w-full bg-slate-200 rounded-xl" />
              </div>
            ))}
          </div>
        ) : tasks.length === 0 ? (
          <div className="bg-white rounded-2xl border border-slate-200/80 p-8 text-center shadow-2xs">
            <CheckCircle2 className="w-10 h-10 text-emerald-600 mx-auto mb-2" />
            <p className="text-sm font-extrabold text-slate-900">All stops completed!</p>
            <p className="text-xs text-slate-500 mt-1">
              Approved pickups and ready-for-drop orders will appear here automatically.
            </p>
          </div>
        ) : (
          <div className="space-y-3.5">
            {tasks.map((task) => {
              const mapsUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
                `${task.addressLine}, ${task.pincode}`,
              )}`;
              const isDrop = task.type === 'DROP';
              const isEnRoute = task.status === 'EN_ROUTE';
              const balanceDue = Math.max(
                0,
                Number(task.order.totalAmount || 0) - Number(task.order.paidAmount || 0),
              );

              return (
                <div
                  key={task.id}
                  className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-2xs space-y-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`px-2.5 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider border tabular-nums ${
                        isDrop
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                          : 'bg-[#EEF2FF] text-[#4338CA] border-[#C7D2FE]'
                      }`}
                    >
                      {task.type} · {task.order.orderNumber}
                    </span>
                    {isEnRoute ? (
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#EEF2FF] text-[#4338CA] border border-[#C7D2FE] text-[10px] font-bold">
                        <span className="w-1.5 h-1.5 rounded-full bg-[#4F46E5] animate-pulse" />
                        <span>On the Way</span>
                      </span>
                    ) : (
                      <span className="text-[11px] font-bold text-slate-500">
                        {task.slotWindow}
                      </span>
                    )}
                  </div>

                  {/* Horizontal Progress Bar */}
                  <StopProgressBar type={task.type} status={task.status} />

                  <div>
                    <h2 className="text-base font-extrabold text-slate-900">
                      {task.order.customer.name}
                    </h2>
                    <p className="text-xs text-slate-600 mt-0.5">
                      {task.addressLine}, {task.pincode}
                    </p>
                    {isDrop && (
                      <div className="mt-2 p-2.5 rounded-xl bg-slate-50 border border-slate-200/80 space-y-1.5 text-xs tabular-nums">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-slate-600">
                            {task.order.items?.reduce((s, it) => s + Number(it.quantity || 1), 0) ||
                              0}{' '}
                            item(s)
                          </span>
                          <div className="flex items-center gap-2">
                            {task.order.publicToken && (
                              <a
                                href={`/track/${encodeURIComponent(task.order.publicToken)}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 text-[11px] font-bold text-[#4F46E5] hover:underline"
                              >
                                <span>View Bill</span>
                                <ExternalLink className="w-3 h-3" />
                              </a>
                            )}
                            <span className="font-extrabold text-slate-900">
                              {balanceDue > 0 ? `Collect: ₹${balanceDue.toFixed(0)}` : 'Paid'}
                            </span>
                          </div>
                        </div>
                        {Array.isArray(task.order.items) && task.order.items.length > 0 && (
                          <div className="pt-1 border-t border-slate-200/70 space-y-0.5 text-[11px] text-slate-600">
                            {task.order.items.slice(0, 4).map((it, idx) => (
                              <div key={it.id || idx} className="flex items-center justify-between gap-2">
                                <span className="truncate">
                                  {Number(it.quantity || 1)}×{' '}
                                  {String(it.service?.itemName || 'Garment').replace(
                                    /^\[ARCHIVED\]\s*/,
                                    '',
                                  )}
                                  {it.service?.serviceType ? ` (${it.service.serviceType})` : ''}
                                </span>
                                <span className="shrink-0 font-semibold text-slate-700">
                                  ₹{Math.round(Number(it.unitPrice || 0) * Number(it.quantity || 1))}
                                </span>
                              </div>
                            ))}
                            {task.order.items.length > 4 && (
                              <p className="text-[10px] text-slate-400">
                                +{task.order.items.length - 4} more item(s)
                              </p>
                            )}
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <a
                      href={`tel:+91${task.order.customer.phone.replace(/\D/g, '').slice(-10)}`}
                      className="inline-flex items-center justify-center gap-1.5 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200/80 text-slate-800 text-xs font-bold transition"
                    >
                      <Phone className="w-3.5 h-3.5 text-[#4F46E5]" />
                      <span>Call</span>
                    </a>
                    <a
                      href={mapsUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center justify-center gap-1.5 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200/80 text-slate-800 text-xs font-bold transition"
                    >
                      <MapPin className="w-3.5 h-3.5 text-[#4F46E5]" />
                      <span>Maps</span>
                    </a>
                  </div>

                  {!isEnRoute ? (
                    <div className="space-y-1.5 pt-0.5">
                      <button
                        type="button"
                        disabled={busyId === task.id}
                        onClick={() => void markEnRoute(task)}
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
                    <div className="space-y-2.5 pt-0.5">
                      {balanceDue > 0 && (
                        <div className="space-y-2">
                          <button
                            type="button"
                            onClick={() =>
                              setOpenQrTaskId((prev) => (prev === task.id ? null : task.id))
                            }
                            className={`w-full py-2.5 rounded-xl border text-xs font-bold inline-flex items-center justify-center gap-1.5 transition ${
                              openQrTaskId === task.id
                                ? 'bg-[#EEF2FF] border-[#C7D2FE] text-[#4338CA]'
                                : 'bg-white border-indigo-200 hover:bg-indigo-50 text-[#4338CA]'
                            }`}
                          >
                            <QrCode className="w-4 h-4" />
                            <span>
                              {openQrTaskId === task.id
                                ? 'Hide Store UPI QR'
                                : `Show Store UPI QR (₹${balanceDue.toFixed(0)})`}
                            </span>
                          </button>

                          {openQrTaskId === task.id && (
                            <UpiQrCode
                              upiId={task.tenant?.upiVpa || ''}
                              payeeName={task.tenant?.name || storeName || 'VastraDesk Store'}
                              amount={balanceDue}
                              orderNumber={task.order.orderNumber}
                              compact
                              showPayAppButton={false}
                            />
                          )}
                        </div>
                      )}

                      {confirmAction?.taskId === task.id ? (
                        <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 space-y-2">
                          <p className="text-xs font-bold text-emerald-950 text-center">
                            Confirm ₹{balanceDue.toFixed(0)} received via{' '}
                            {confirmAction.kind === 'DROP_UPI' ? 'UPI' : 'Cash'}?
                          </p>
                          <div className="grid grid-cols-2 gap-2">
                            <button
                              type="button"
                              disabled={busyId === task.id}
                              onClick={() => setConfirmAction(null)}
                              className="py-2 rounded-lg bg-white border border-slate-200 text-slate-700 text-xs font-bold"
                            >
                              Cancel
                            </button>
                            <button
                              type="button"
                              disabled={busyId === task.id}
                              onClick={() =>
                                void markComplete(
                                  task,
                                  confirmAction.kind === 'DROP_UPI' ? 'UPI' : 'CASH',
                                )
                              }
                              className="py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold disabled:opacity-60"
                            >
                              Confirm Delivered
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div className="space-y-1.5">
                          <p className="text-[11px] font-medium text-slate-500 text-center">
                            At customer&apos;s doorstep? Hand over clothes &amp; collect ₹
                            {balanceDue.toFixed(0)} first, then confirm payment:
                          </p>
                          <div className="grid grid-cols-2 gap-2">
                            <button
                              type="button"
                              disabled={busyId === task.id}
                              onClick={() =>
                                setConfirmAction({ taskId: task.id, kind: 'DROP_UPI' })
                              }
                              className="py-2.5 rounded-xl bg-[#4F46E5] hover:bg-[#4338CA] text-white text-xs font-bold disabled:opacity-60 transition"
                            >
                              Paid via UPI
                            </button>
                            <button
                              type="button"
                              disabled={busyId === task.id}
                              onClick={() =>
                                setConfirmAction({ taskId: task.id, kind: 'DROP_CASH' })
                              }
                              className="py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold disabled:opacity-60 transition"
                            >
                              Paid via Cash
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="space-y-2.5 pt-0.5">
                      <CollectionProofInput
                        uploadEndpoint={`/api/v1/dispatch/tasks/${encodeURIComponent(task.id)}/proof-photo`}
                        note={collectionNotes[task.id] || ''}
                        onNoteChange={(val) =>
                          setCollectionNotes((prev) => ({ ...prev, [task.id]: val }))
                        }
                        photoUrl={collectionPhotos[task.id] ?? task.proofPhotoKey ?? null}
                        onPhotoUrlChange={(url) =>
                          setCollectionPhotos((prev) => ({ ...prev, [task.id]: url }))
                        }
                        disabled={busyId === task.id}
                      />

                      {confirmAction?.taskId === task.id &&
                      confirmAction.kind === 'PICKUP_ONLY' ? (
                        <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 space-y-2">
                          <p className="text-xs font-bold text-emerald-950 text-center">
                            Confirm laundry bag collected from customer?
                          </p>
                          {(collectionNotes[task.id] || '').trim() ||
                          (collectionPhotos[task.id] ?? task.proofPhotoKey) ? (
                            <p className="text-[11px] text-emerald-800 text-center">
                              {(collectionNotes[task.id] || '').trim() ? 'Note attached' : ''}
                              {(collectionNotes[task.id] || '').trim() &&
                              (collectionPhotos[task.id] ?? task.proofPhotoKey)
                                ? ' · '
                                : ''}
                              {collectionPhotos[task.id] ?? task.proofPhotoKey
                                ? 'Photo proof attached'
                                : ''}
                            </p>
                          ) : (
                            <p className="text-[11px] text-amber-800 text-center">
                              Tip: Adding a quick piece count or bag photo helps avoid missed items.
                            </p>
                          )}
                          <div className="grid grid-cols-2 gap-2">
                            <button
                              type="button"
                              disabled={busyId === task.id}
                              onClick={() => setConfirmAction(null)}
                              className="py-2 rounded-lg bg-white border border-slate-200 text-slate-700 text-xs font-bold"
                            >
                              Cancel
                            </button>
                            <button
                              type="button"
                              disabled={busyId === task.id}
                              onClick={() => void markComplete(task)}
                              className="py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold disabled:opacity-60"
                            >
                              Confirm Collected
                            </button>
                          </div>
                        </div>
                      ) : (
                        <button
                          type="button"
                          disabled={busyId === task.id}
                          onClick={() =>
                            setConfirmAction({ taskId: task.id, kind: 'PICKUP_ONLY' })
                          }
                          className="w-full py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 shadow-xs disabled:opacity-60 transition"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Mark Laundry Collected</span>
                        </button>
                      )}
                      <p className="text-[11px] text-slate-400 text-center">
                        Store desk will count garments &amp; send the estimated bill to the customer.
                      </p>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
