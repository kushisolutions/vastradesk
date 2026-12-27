import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  ClipboardEdit,
  LogOut,
  MapPin,
  Navigation,
  Phone,
  RefreshCw,
} from 'lucide-react';
import { apiFetch } from '../../lib/apiClient';
import {
  PickupOrderItemsModal,
  type ExistingOrderLine,
} from './PickupOrderItemsModal';
import { StopProgressBar } from './StopProgressBar';

interface RiderTask {
  id: string;
  type: 'PICKUP' | 'DROP';
  status: 'PENDING' | 'ASSIGNED' | 'EN_ROUTE' | 'COMPLETED' | 'FAILED';
  addressLine: string;
  pincode: string;
  slotDate: string;
  slotWindow: string;
  order: {
    id: string;
    orderNumber: string;
    totalAmount: string | number;
    paidAmount?: string | number;
    paymentStatus: string;
    notes?: string | null;
    items?: ExistingOrderLine[];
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
  const [itemizingTask, setItemizingTask] = useState<RiderTask | null>(null);
  const [confirmAction, setConfirmAction] = useState<{
    taskId: string;
    kind: 'PICKUP_ONLY' | 'DROP_UPI' | 'DROP_CASH';
  } | null>(null);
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
      setTasks(list.filter((t) => t.status !== 'COMPLETED' && t.status !== 'FAILED'));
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
      await apiFetch(`/api/v1/dispatch/tasks/${encodeURIComponent(task.id)}/deliver`, {
        method: 'PATCH',
        body: JSON.stringify(mode ? { mode } : {}),
      });
      setConfirmAction(null);
      await loadTasks({ silent: true });
    } catch (err: any) {
      setError(err?.message || 'Update failed.');
    } finally {
      setBusyId(null);
    }
  };

  const handlePickupWithItems = async (payload: {
    items: Array<{
      serviceId: string;
      quantity: number;
      weightKg?: number;
      unitPrice: number;
      pricingUnit: 'PIECE' | 'KG';
    }>;
    notes?: string;
  }) => {
    if (!itemizingTask) return;
    setBusyId(itemizingTask.id);
    setError(null);
    try {
      await apiFetch(
        `/api/v1/dispatch/tasks/${encodeURIComponent(itemizingTask.id)}/deliver`,
        {
          method: 'PATCH',
          body: JSON.stringify({
            items: payload.items,
            notes: payload.notes,
          }),
        },
      );
      setItemizingTask(null);
      await loadTasks({ silent: true });
    } catch (err: any) {
      setError(err?.message || 'Could not complete pickup with items.');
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
                    <span
                      className={`text-[11px] font-bold ${
                        isEnRoute ? 'text-amber-600' : 'text-slate-500'
                      }`}
                    >
                      {isEnRoute ? '● On the Way' : task.slotWindow}
                    </span>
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
                      <div className="mt-2 p-2.5 rounded-xl bg-slate-50 border border-slate-200/80 flex items-center justify-between text-xs tabular-nums">
                        <span className="text-slate-600">
                          {task.order.items?.reduce((s, it) => s + Number(it.quantity || 1), 0) ||
                            0}{' '}
                          item(s)
                        </span>
                        <span className="font-extrabold text-slate-900">
                          Collect: ₹{balanceDue.toFixed(0)}
                        </span>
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
                    <div className="space-y-2 pt-0.5">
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
                      )}
                    </div>
                  ) : (
                    <div className="space-y-2 pt-0.5">
                      <button
                        type="button"
                        disabled={busyId === task.id}
                        onClick={() => setItemizingTask(task)}
                        className="w-full py-2.5 rounded-xl bg-[#4F46E5] hover:bg-[#4338CA] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 disabled:opacity-60 transition"
                      >
                        <ClipboardEdit className="w-3.5 h-3.5" />
                        <span>Collect &amp; Add Items Now</span>
                      </button>

                      {confirmAction?.taskId === task.id &&
                      confirmAction.kind === 'PICKUP_ONLY' ? (
                        <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 space-y-2">
                          <p className="text-xs font-bold text-amber-950 text-center">
                            Confirm laundry bag collected from customer?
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
                          className="w-full py-2 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-bold disabled:opacity-60 transition"
                        >
                          Mark Laundry Collected (Count at Store)
                        </button>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      <PickupOrderItemsModal
        open={Boolean(itemizingTask)}
        orderNumber={itemizingTask?.order.orderNumber || ''}
        customerName={itemizingTask?.order.customer.name || ''}
        initialItems={itemizingTask?.order.items}
        initialNotes={itemizingTask?.order.notes}
        submitLabel="Mark Picked Up & Send Bill"
        submitting={Boolean(itemizingTask && busyId === itemizingTask.id)}
        onClose={() => setItemizingTask(null)}
        onSubmit={handlePickupWithItems}
      />
    </div>
  );
};
