import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Clock,
  Copy,
  ExternalLink,
  MapPin,
  MessageCircle,
  Navigation,
  PackageCheck,
  Phone,
  RefreshCw,
  Search,
  Truck,
  X,
  XCircle,
} from 'lucide-react';
import { apiFetch } from '../../lib/apiClient';

interface PickupInquiry {
  id: string;
  customerName: string;
  customerPhone: string;
  addressLine: string;
  landmark: string | null;
  pincode: string;
  preferredDate: string;
  slotWindow: string;
  notes: string | null;
  status: 'PENDING' | 'APPROVED' | 'REJECTED' | 'CANCELLED';
  orderId: string | null;
  order?: {
    id: string;
    orderNumber: string;
    publicToken: string;
    status: string;
    totalAmount: string | number;
    paidAmount: string | number;
    paymentStatus: string;
  } | null;
  createdAt: string;
}

interface DeliveryTask {
  id: string;
  type: 'PICKUP' | 'DROP';
  status: 'PENDING' | 'ASSIGNED' | 'EN_ROUTE' | 'COMPLETED' | 'FAILED';
  addressLine: string;
  pincode: string;
  slotDate: string;
  slotWindow: string;
  collectedMode: string | null;
  notes: string | null;
  order: {
    id: string;
    orderNumber: string;
    publicToken?: string;
    status?: string;
    totalAmount: string | number;
    paidAmount?: string | number;
    paymentStatus: string;
    customer: {
      name: string;
      phone: string;
      address: string | null;
    };
  };
}

interface RecentActionAlert {
  title: string;
  subtitle: string;
  waUrl: string;
  trackUrl: string;
  waButtonLabel: string;
}

interface PickupDispatchPageProps {
  apiBaseUrl?: string;
  storeCode?: string;
  onOpenRider?: () => void;
  onPendingCountChange?: (count: number) => void;
}

export const PickupDispatchPage: React.FC<PickupDispatchPageProps> = ({
  storeCode,
  onOpenRider,
  onPendingCountChange,
}) => {
  const [tab, setTab] = useState<'INQUIRIES' | 'TASKS'>('INQUIRIES');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'PENDING' | 'APPROVED' | 'REJECTED'>(
    'ALL',
  );
  const [searchQuery, setSearchQuery] = useState('');
  const [inquiries, setInquiries] = useState<PickupInquiry[]>([]);
  const [tasks, setTasks] = useState<DeliveryTask[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);
  const [copiedTrackId, setCopiedTrackId] = useState<string | null>(null);
  const [actionAlert, setActionAlert] = useState<RecentActionAlert | null>(null);

  const onPendingCountChangeRef = useRef(onPendingCountChange);
  onPendingCountChangeRef.current = onPendingCountChange;
  const hasLoadedRef = useRef(false);
  const inFlightRef = useRef(false);

  const loadData = useCallback(async (opts?: { silent?: boolean }) => {
    if (inFlightRef.current) return;
    inFlightRef.current = true;
    if (!hasLoadedRef.current && !opts?.silent) {
      setLoading(true);
    } else {
      setRefreshing(true);
    }
    setError(null);
    try {
      const [inqData, taskData] = await Promise.all([
        apiFetch('/api/v1/dispatch/inquiries', {
          suppress401Log: true,
          bypassCache: true,
        }),
        apiFetch('/api/v1/dispatch/tasks', {
          suppress401Log: true,
          bypassCache: true,
        }),
      ]);
      const nextInquiries = Array.isArray(inqData) ? (inqData as PickupInquiry[]) : [];
      const nextTasks = Array.isArray(taskData) ? (taskData as DeliveryTask[]) : [];
      setInquiries(nextInquiries);
      setTasks(nextTasks);
      hasLoadedRef.current = true;
      onPendingCountChangeRef.current?.(
        nextInquiries.filter((item) => item.status === 'PENDING').length,
      );
    } catch (err: any) {
      setError(err?.message || 'Failed to load dispatch data.');
    } finally {
      inFlightRef.current = false;
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const buildTrackUrl = (publicToken?: string | null): string => {
    if (!publicToken) return '';
    return `${window.location.origin}/track/${encodeURIComponent(publicToken)}`;
  };

  const buildWaUrl = (phone: string, text: string): string =>
    `https://wa.me/91${phone.replace(/\D/g, '').slice(-10)}?text=${encodeURIComponent(text)}`;

  const handleCopyTrackUrl = async (key: string, url: string) => {
    if (!url) return;
    await navigator.clipboard.writeText(url).catch(() => {});
    setCopiedTrackId(key);
    setTimeout(() => setCopiedTrackId((prev) => (prev === key ? null : prev)), 2000);
  };

  const handleScheduleDrop = async (task: DeliveryTask) => {
    setBusyId(task.id);
    setError(null);
    try {
      await apiFetch('/api/v1/dispatch/tasks/drop', {
        method: 'POST',
        body: JSON.stringify({
          orderId: task.order.id,
          addressLine: task.addressLine,
          pincode: task.pincode,
          slotWindow: 'EVENING',
        }),
      });
      const trackUrl = buildTrackUrl(task.order.publicToken);
      const due = Math.max(
        0,
        Number(task.order.totalAmount || 0) - Number(task.order.paidAmount || 0),
      );
      const dueLine = due > 0 ? ` Balance due: ₹${due.toFixed(0)} (UPI / Cash on drop).` : '';
      const waText = `Hi ${task.order.customer.name}, great news! Your laundry order ${task.order.orderNumber} is READY for doorstep drop.${dueLine}${
        trackUrl ? ` Track live status & pay via UPI: ${trackUrl}` : ''
      }`;
      setActionAlert({
        title: `Drop scheduled for ${task.order.orderNumber}`,
        subtitle: `Notify ${task.order.customer.name} on WhatsApp that their clothes are ready for delivery.`,
        waUrl: buildWaUrl(task.order.customer.phone, waText),
        trackUrl,
        waButtonLabel: 'Send Ready & Drop WhatsApp',
      });
      await loadData({ silent: true });
    } catch (err: any) {
      setError(err?.message || 'Could not schedule drop task.');
    } finally {
      setBusyId(null);
    }
  };

  const handleCopyBookingLink = async () => {
    if (!storeCode) return;
    const url = `${window.location.origin}/p/${encodeURIComponent(storeCode)}`;
    await navigator.clipboard.writeText(url).catch(() => {});
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2000);
  };

  const handleApprove = async (inq: PickupInquiry) => {
    setBusyId(inq.id);
    setError(null);
    try {
      const res = await apiFetch(
        `/api/v1/dispatch/inquiries/${encodeURIComponent(inq.id)}/approve`,
        {
          method: 'POST',
          body: JSON.stringify({ turnaroundDays: 2 }),
        },
      );
      const orderNum = res?.order?.orderNumber || '';
      const publicToken = res?.order?.publicToken || '';
      const trackUrl = buildTrackUrl(publicToken);
      const dateLabel = new Date(inq.preferredDate).toLocaleDateString('en-IN', {
        day: 'numeric',
        month: 'short',
      });
      const waText = `Hi ${inq.customerName}, your doorstep pickup${
        orderNum ? ` (${orderNum})` : ''
      } for ${dateLabel} (${inq.slotWindow}) is CONFIRMED! Our rider will collect your bag shortly.${
        trackUrl ? ` Track live order status anytime: ${trackUrl}` : ''
      }`;
      setActionAlert({
        title: `Pickup approved${orderNum ? ` · ${orderNum}` : ''}`,
        subtitle: `Send ${inq.customerName} their confirmation & live order tracking link on WhatsApp.`,
        waUrl: buildWaUrl(inq.customerPhone, waText),
        trackUrl,
        waButtonLabel: 'Send Confirmation + Track Link on WhatsApp',
      });
      await loadData({ silent: true });
    } catch (err: any) {
      setError(err?.message || 'Could not approve request.');
    } finally {
      setBusyId(null);
    }
  };

  const handleReject = async (id: string) => {
    setBusyId(id);
    setError(null);
    try {
      await apiFetch(`/api/v1/dispatch/inquiries/${encodeURIComponent(id)}/reject`, {
        method: 'PATCH',
        body: JSON.stringify({ reason: 'Slot unavailable' }),
      });
      await loadData({ silent: true });
    } catch (err: any) {
      setError(err?.message || 'Could not reject request.');
    } finally {
      setBusyId(null);
    }
  };

  const pendingCount = useMemo(
    () => inquiries.filter((i) => i.status === 'PENDING').length,
    [inquiries],
  );
  const activeTaskCount = useMemo(
    () => tasks.filter((t) => t.status !== 'COMPLETED' && t.status !== 'FAILED').length,
    [tasks],
  );

  const filteredInquiries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return inquiries.filter((inq) => {
      if (statusFilter !== 'ALL' && inq.status !== statusFilter) return false;
      if (!q) return true;
      return (
        inq.customerName.toLowerCase().includes(q) ||
        inq.customerPhone.toLowerCase().includes(q) ||
        inq.pincode.toLowerCase().includes(q) ||
        inq.addressLine.toLowerCase().includes(q)
      );
    });
  }, [inquiries, statusFilter, searchQuery]);

  const filteredTasks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return tasks;
    return tasks.filter(
      (task) =>
        task.order.orderNumber.toLowerCase().includes(q) ||
        task.order.customer.name.toLowerCase().includes(q) ||
        task.order.customer.phone.toLowerCase().includes(q) ||
        task.pincode.toLowerCase().includes(q) ||
        task.addressLine.toLowerCase().includes(q),
    );
  }, [tasks, searchQuery]);

  return (
    <div className="max-w-[1440px] mx-auto px-3 sm:px-7 py-3.5 sm:py-6 space-y-3.5 sm:space-y-5">
      {/* Header & Actions (matches Orders & Rack Tracking) */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl sm:text-[28px] font-extrabold text-slate-900 tracking-tight">
            Pickup &amp; Drop Dispatch
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            Approve online doorstep pickup requests in 1 tap and manage rider stops.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {storeCode && (
            <button
              type="button"
              onClick={() => void handleCopyBookingLink()}
              className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700 transition"
            >
              {copiedLink ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-600" />
                  <span className="text-emerald-700">Copied /p/{storeCode}</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5 text-[#4F46E5]" />
                  <span>Copy Pickup Link</span>
                </>
              )}
            </button>
          )}
          <a
            href="/rider"
            onClick={(e) => {
              if (onOpenRider) {
                e.preventDefault();
                onOpenRider();
              }
            }}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-[#4F46E5] hover:bg-[#4338CA] text-white text-xs font-bold shadow-xs transition"
          >
            <Navigation className="w-3.5 h-3.5" />
            <span>Rider Run Sheet</span>
          </a>
          <button
            type="button"
            disabled={loading || refreshing}
            onClick={() => void loadData({ silent: true })}
            title="Refresh dispatch queue"
            className="p-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 disabled:opacity-60 shrink-0 transition"
          >
            <RefreshCw className={`w-4 h-4 ${loading || refreshing ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* Filter & Tab Bar Card (matches OrdersPage) */}
      <div className="bg-white border border-slate-200/80 rounded-2xl p-3.5 shadow-2xs space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
            <button
              type="button"
              onClick={() => setTab('INQUIRIES')}
              className={`px-3.5 py-1.5 rounded-full text-xs font-bold border whitespace-nowrap shrink-0 transition tabular-nums inline-flex items-center gap-1.5 ${
                tab === 'INQUIRIES'
                  ? 'bg-[#4F46E5] text-white border-[#4F46E5]'
                  : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50 hover:text-slate-900'
              }`}
            >
              <span>Pickup Requests</span>
              <span
                className={`px-1.5 py-0.5 rounded-full text-[10px] font-extrabold leading-none ${
                  tab === 'INQUIRIES'
                    ? 'bg-white/20 text-white'
                    : pendingCount > 0
                      ? 'bg-amber-100 text-amber-800'
                      : 'bg-slate-100 text-slate-600'
                }`}
              >
                {pendingCount > 0 ? `${pendingCount} pending` : inquiries.length}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setTab('TASKS')}
              className={`px-3.5 py-1.5 rounded-full text-xs font-bold border whitespace-nowrap shrink-0 transition tabular-nums inline-flex items-center gap-1.5 ${
                tab === 'TASKS'
                  ? 'bg-[#4F46E5] text-white border-[#4F46E5]'
                  : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50 hover:text-slate-900'
              }`}
            >
              <span>Rider Tasks</span>
              <span
                className={`px-1.5 py-0.5 rounded-full text-[10px] font-extrabold leading-none ${
                  tab === 'TASKS' ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-600'
                }`}
              >
                {activeTaskCount > 0 ? `${activeTaskCount} active` : tasks.length}
              </span>
            </button>

            {tab === 'INQUIRIES' && (
              <div className="hidden sm:flex items-center gap-1 pl-2 ml-1 border-l border-slate-200">
                {(['ALL', 'PENDING', 'APPROVED', 'REJECTED'] as const).map((st) => {
                  const active = statusFilter === st;
                  return (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setStatusFilter(st)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition ${
                        active
                          ? 'bg-[#EEF2FF] text-[#4338CA]'
                          : 'text-slate-500 hover:bg-slate-100 hover:text-slate-800'
                      }`}
                    >
                      {st === 'ALL' ? 'All' : st[0] + st.slice(1).toLowerCase()}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <div className="relative w-full lg:w-72">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={
                tab === 'INQUIRIES'
                  ? 'Search customer, phone, pincode...'
                  : 'Search order #, customer, pincode...'
              }
              className="w-full pl-9 pr-8 py-2 rounded-xl border border-slate-200 bg-white text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500/25 focus:border-indigo-500"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="p-1 text-slate-400 hover:text-slate-600 absolute right-2 top-1/2 -translate-y-1/2"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      </div>

      {error && (
        <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-700">
          {error}
        </div>
      )}

      {actionAlert && (
        <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-sm font-extrabold text-emerald-950">{actionAlert.title}</p>
            <p className="text-xs text-emerald-800 mt-0.5">{actionAlert.subtitle}</p>
          </div>
          <div className="flex items-center gap-2 flex-wrap shrink-0">
            <a
              href={actionAlert.waUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-xs transition"
            >
              <MessageCircle className="w-3.5 h-3.5" />
              <span>{actionAlert.waButtonLabel}</span>
            </a>
            {actionAlert.trackUrl && (
              <button
                type="button"
                onClick={() => void handleCopyTrackUrl('alert', actionAlert.trackUrl)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white border border-emerald-200 text-emerald-800 text-xs font-bold hover:bg-emerald-100/60 transition"
              >
                {copiedTrackId === 'alert' ? (
                  <>
                    <Check className="w-3.5 h-3.5" />
                    <span>Copied Link</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    <span>Copy Track Link</span>
                  </>
                )}
              </button>
            )}
            <button
              type="button"
              aria-label="Dismiss alert"
              onClick={() => setActionAlert(null)}
              className="p-1.5 rounded-lg text-emerald-700 hover:bg-emerald-100 transition"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((n) => (
            <div
              key={n}
              className="bg-white rounded-2xl border border-slate-200/80 p-5 animate-pulse flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-2xs"
            >
              <div className="space-y-2 flex-1">
                <div className="h-4 w-44 bg-slate-200 rounded" />
                <div className="h-3 w-72 bg-slate-100 rounded" />
                <div className="h-3 w-52 bg-slate-100 rounded" />
              </div>
              <div className="flex gap-2">
                <div className="h-9 w-24 bg-slate-200 rounded-xl" />
                <div className="h-9 w-20 bg-slate-100 rounded-xl" />
              </div>
            </div>
          ))}
        </div>
      ) : tab === 'INQUIRIES' ? (
        <div className="space-y-3">
          {filteredInquiries.length === 0 ? (
            <div className="bg-white rounded-2xl border border-slate-200/80 p-10 text-center shadow-2xs space-y-2">
              <div className="w-11 h-11 rounded-2xl bg-[#EEF2FF] text-[#4F46E5] flex items-center justify-center mx-auto">
                <Truck className="w-5 h-5" />
              </div>
              <p className="text-sm font-extrabold text-slate-900">
                {inquiries.length === 0
                  ? 'No doorstep pickup requests yet'
                  : 'No matching pickup requests'}
              </p>
              <p className="text-xs text-slate-500 max-w-md mx-auto">
                {inquiries.length === 0
                  ? `Share your booking link ${storeCode ? `/p/${storeCode}` : '/pickup'} with customers to receive zero-fee doorstep pickup bookings.`
                  : 'Try clearing your search or switching the status filter.'}
              </p>
            </div>
          ) : (
            filteredInquiries.map((inq) => {
              const isPending = inq.status === 'PENDING';
              const dateLabel = new Date(inq.preferredDate).toLocaleDateString('en-IN', {
                day: 'numeric',
                month: 'short',
              });
              const trackUrl = buildTrackUrl(inq.order?.publicToken);
              const orderStatus = String(inq.order?.status || '').toUpperCase();
              const isOrderReady = orderStatus === 'READY';
              const dueAmount = inq.order
                ? Math.max(
                    0,
                    Number(inq.order.totalAmount || 0) - Number(inq.order.paidAmount || 0),
                  )
                : 0;
              const waConfirmUrl = buildWaUrl(
                inq.customerPhone,
                isOrderReady
                  ? `Hi ${inq.customerName}, great news! Your order ${inq.order?.orderNumber || ''} is READY for pickup/delivery.${
                      dueAmount > 0 ? ` Balance due: ₹${dueAmount.toFixed(0)}.` : ''
                    }${trackUrl ? ` Track status & pay via UPI: ${trackUrl}` : ''}`
                  : `Hi ${inq.customerName}, your pickup request${
                      inq.order?.orderNumber ? ` (${inq.order.orderNumber})` : ''
                    } for ${dateLabel} (${inq.slotWindow}) is confirmed! Our rider will reach you shortly.${
                      trackUrl ? ` Track live order status anytime: ${trackUrl}` : ''
                    }`,
              );

              return (
                <div
                  key={inq.id}
                  className="bg-white rounded-2xl border border-slate-200/80 hover:border-slate-300 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-2xs transition"
                >
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="text-sm sm:text-base font-extrabold text-slate-900">
                        {inq.customerName}
                      </h3>
                      <span
                        className={`px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wide ${
                          inq.status === 'PENDING'
                            ? 'bg-amber-50 text-amber-800 border border-amber-200'
                            : inq.status === 'APPROVED'
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                              : 'bg-slate-100 text-slate-600 border border-slate-200'
                        }`}
                      >
                        {inq.status}
                      </span>
                      {inq.order?.orderNumber && (
                        <span className="px-2 py-0.5 rounded-md bg-[#EEF2FF] text-[#4338CA] border border-[#C7D2FE] text-[10px] font-bold tabular-nums">
                          {inq.order.orderNumber} · {inq.order.status}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-600 flex items-center gap-1.5">
                      <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <span>
                        {inq.addressLine} ({inq.pincode})
                        {inq.landmark ? ` · ${inq.landmark}` : ''}
                      </span>
                    </p>
                    <p className="text-xs text-slate-500 flex items-center gap-3 flex-wrap tabular-nums">
                      <span className="inline-flex items-center gap-1">
                        <Phone className="w-3.5 h-3.5 text-slate-400" /> +91 {inq.customerPhone}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Clock className="w-3.5 h-3.5 text-slate-400" /> {dateLabel} ·{' '}
                        {inq.slotWindow}
                      </span>
                    </p>
                    {inq.notes && (
                      <p className="text-xs text-slate-500 italic">Note: {inq.notes}</p>
                    )}
                  </div>

                  <div className="flex items-center gap-2 flex-wrap shrink-0">
                    {isPending ? (
                      <>
                        <button
                          type="button"
                          disabled={busyId === inq.id}
                          onClick={() => void handleApprove(inq)}
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#4F46E5] hover:bg-[#4338CA] disabled:opacity-60 text-white text-xs font-bold shadow-xs transition"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Approve</span>
                        </button>
                        <button
                          type="button"
                          disabled={busyId === inq.id}
                          onClick={() => void handleReject(inq.id)}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-rose-200 hover:bg-rose-50 disabled:opacity-60 text-rose-600 text-xs font-bold transition"
                        >
                          <XCircle className="w-3.5 h-3.5" />
                          <span>Reject</span>
                        </button>
                      </>
                    ) : (
                      <>
                        {trackUrl && (
                          <a
                            href={trackUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-bold transition"
                          >
                            <ExternalLink className="w-3.5 h-3.5 text-[#4F46E5]" />
                            <span>Live Track</span>
                          </a>
                        )}
                        <a
                          href={waConfirmUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-bold hover:bg-emerald-100 transition"
                        >
                          <MessageCircle className="w-3.5 h-3.5" />
                          <span>{isOrderReady ? 'WhatsApp Ready' : 'WhatsApp Track Link'}</span>
                        </a>
                      </>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      ) : (
        <div className="space-y-3">
          {filteredTasks.length === 0 ? (
            <div className="bg-white rounded-2xl border border-slate-200/80 p-10 text-center shadow-2xs space-y-2">
              <div className="w-11 h-11 rounded-2xl bg-[#EEF2FF] text-[#4F46E5] flex items-center justify-center mx-auto">
                <Navigation className="w-5 h-5" />
              </div>
              <p className="text-sm font-extrabold text-slate-900">
                {tasks.length === 0 ? 'No rider tasks assigned yet' : 'No matching rider tasks'}
              </p>
              <p className="text-xs text-slate-500">
                Approve a pickup request to automatically create a doorstep pickup task.
              </p>
            </div>
          ) : (
            filteredTasks.map((task) => {
              const mapsUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
                `${task.addressLine}, ${task.pincode}`,
              )}`;
              const hasDropForOrder = tasks.some(
                (t) =>
                  t.order.id === task.order.id &&
                  t.type === 'DROP' &&
                  t.status !== 'FAILED',
              );
              const canScheduleDrop =
                task.type === 'PICKUP' &&
                task.status === 'COMPLETED' &&
                !hasDropForOrder &&
                task.order.status !== 'DELIVERED' &&
                task.order.status !== 'CANCELLED';
              const trackUrl = buildTrackUrl(task.order.publicToken);
              const due = Math.max(
                0,
                Number(task.order.totalAmount || 0) - Number(task.order.paidAmount || 0),
              );
              const isReadyOrDrop = task.type === 'DROP' || task.order.status === 'READY';
              const taskWaUrl = buildWaUrl(
                task.order.customer.phone,
                isReadyOrDrop
                  ? `Hi ${task.order.customer.name}, great news! Your order ${task.order.orderNumber} is READY for doorstep drop/pickup.${
                      due > 0 ? ` Balance due: ₹${due.toFixed(0)} (UPI / Cash).` : ''
                    }${trackUrl ? ` Track live status & pay via UPI: ${trackUrl}` : ''}`
                  : task.status === 'COMPLETED'
                    ? `Hi ${task.order.customer.name}, we have picked up your laundry bag (${task.order.orderNumber}) and started processing it.${
                        trackUrl ? ` Track live status anytime: ${trackUrl}` : ''
                      }`
                    : `Hi ${task.order.customer.name}, your doorstep pickup (${task.order.orderNumber}) for ${task.slotWindow} is confirmed!${
                        trackUrl ? ` Track live status anytime: ${trackUrl}` : ''
                      }`,
              );

              return (
                <div
                  key={task.id}
                  className="bg-white rounded-2xl border border-slate-200/80 hover:border-slate-300 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-2xs transition"
                >
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <Truck className="w-4 h-4 text-[#4F46E5] shrink-0" />
                      <span className="text-sm font-extrabold text-slate-900 tabular-nums">
                        {task.order.orderNumber} · {task.type}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wide ${
                          task.status === 'COMPLETED'
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                            : 'bg-indigo-50 text-[#4338CA] border border-indigo-200'
                        }`}
                      >
                        {task.status}
                      </span>
                      {task.collectedMode && (
                        <span className="px-2 py-0.5 rounded-md bg-emerald-50 border border-emerald-200 text-[10px] font-bold text-emerald-700">
                          Paid ({task.collectedMode})
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-700 font-semibold tabular-nums">
                      {task.order.customer.name} · +91 {task.order.customer.phone}
                    </p>
                    <p className="text-xs text-slate-500">
                      {task.addressLine} ({task.pincode}) · {task.slotWindow}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 flex-wrap shrink-0">
                    {canScheduleDrop && (
                      <button
                        type="button"
                        disabled={busyId === task.id}
                        onClick={() => void handleScheduleDrop(task)}
                        className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs font-bold shadow-xs transition"
                      >
                        <PackageCheck className="w-3.5 h-3.5" />
                        <span>Schedule Drop</span>
                      </button>
                    )}
                    <a
                      href={taskWaUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 text-emerald-700 text-xs font-bold transition"
                    >
                      <MessageCircle className="w-3.5 h-3.5" />
                      <span>{isReadyOrDrop ? 'WhatsApp Ready' : 'WhatsApp'}</span>
                    </a>
                    {trackUrl && (
                      <a
                        href={trackUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-bold transition"
                      >
                        <ExternalLink className="w-3.5 h-3.5 text-[#4F46E5]" />
                        <span>Track</span>
                      </a>
                    )}
                    <a
                      href={mapsUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-bold transition"
                    >
                      <MapPin className="w-3.5 h-3.5 text-[#4F46E5]" />
                      <span>Maps</span>
                    </a>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}
    </div>
  );
};
