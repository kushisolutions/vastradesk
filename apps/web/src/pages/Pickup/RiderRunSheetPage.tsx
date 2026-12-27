import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowLeft, CheckCircle2, MapPin, Phone, RefreshCw } from 'lucide-react';
import { apiFetch } from '../../lib/apiClient';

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
    paymentStatus: string;
    customer: {
      name: string;
      phone: string;
    };
  };
}

interface RiderRunSheetPageProps {
  apiBaseUrl?: string;
}

export const RiderRunSheetPage: React.FC<RiderRunSheetPageProps> = () => {
  const [tasks, setTasks] = useState<RiderTask[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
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

  const markComplete = async (task: RiderTask, mode?: 'UPI' | 'CASH') => {
    setBusyId(task.id);
    setError(null);
    try {
      await apiFetch(`/api/v1/dispatch/tasks/${encodeURIComponent(task.id)}/deliver`, {
        method: 'PATCH',
        body: JSON.stringify(mode ? { mode } : {}),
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
        <a
          href="/dispatch"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-slate-900 transition"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Back to Pickup &amp; Drop Dispatch</span>
        </a>

        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-xl font-extrabold text-slate-900 tracking-tight">
              Rider Run Sheet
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
              New approved pickups and scheduled drops will appear here.
            </p>
          </div>
        ) : (
          <div className="space-y-3.5">
            {tasks.map((task) => {
              const mapsUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
                `${task.addressLine}, ${task.pincode}`,
              )}`;
              const isDrop = task.type === 'DROP';

              return (
                <div
                  key={task.id}
                  className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-2xs space-y-3"
                >
                  <div className="flex items-center justify-between">
                    <span className="px-2.5 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider bg-[#EEF2FF] text-[#4338CA] border border-[#C7D2FE] tabular-nums">
                      {task.type} · {task.order.orderNumber}
                    </span>
                    <span className="text-[11px] font-semibold text-slate-500">
                      {task.slotWindow}
                    </span>
                  </div>

                  <div>
                    <h2 className="text-base font-extrabold text-slate-900">
                      {task.order.customer.name}
                    </h2>
                    <p className="text-xs text-slate-600 mt-0.5">
                      {task.addressLine}, {task.pincode}
                    </p>
                    {isDrop && (
                      <p className="text-sm font-extrabold text-slate-900 mt-1 tabular-nums">
                        Collect: ₹{Number(task.order.totalAmount || 0).toFixed(0)}
                      </p>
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

                  {isDrop ? (
                    <div className="grid grid-cols-2 gap-2 pt-1">
                      <button
                        type="button"
                        disabled={busyId === task.id}
                        onClick={() => void markComplete(task, 'UPI')}
                        className="py-2.5 rounded-xl bg-[#4F46E5] hover:bg-[#4338CA] text-white text-xs font-bold disabled:opacity-60 transition"
                      >
                        Paid via UPI
                      </button>
                      <button
                        type="button"
                        disabled={busyId === task.id}
                        onClick={() => void markComplete(task, 'CASH')}
                        className="py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold disabled:opacity-60 transition"
                      >
                        Paid via Cash
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      disabled={busyId === task.id}
                      onClick={() => void markComplete(task)}
                      className="w-full py-2.5 rounded-xl bg-[#4F46E5] hover:bg-[#4338CA] text-white text-xs font-bold disabled:opacity-60 transition"
                    >
                      Mark Bag Picked Up
                    </button>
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
