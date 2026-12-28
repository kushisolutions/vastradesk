import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  Check,
  CheckCircle2,
  ClipboardList,
  Clock,
  Copy,
  ExternalLink,
  FileText,
  Link2,
  MapPin,
  Navigation,
  PackageCheck,
  Phone,
  RefreshCw,
  Search,
  Share2,
  Truck,
  UserCheck,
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
    deliveryTasks?: Array<{
      id: string;
      type: 'PICKUP' | 'DROP';
      status: string;
      slotWindow: string;
    }>;
    items?: Array<{ id: string; quantity: number }>;
  } | null;
  createdAt: string;
}

interface DeliveryTask {
  id: string;
  type: 'PICKUP' | 'DROP';
  status: 'PENDING' | 'ASSIGNED' | 'EN_ROUTE' | 'COMPLETED' | 'FAILED';
  riderId?: string | null;
  addressLine: string;
  pincode: string;
  slotDate: string;
  slotWindow: string;
  collectedMode: string | null;
  notes: string | null;
  proofPhotoKey?: string | null;
  order: {
    id: string;
    orderNumber: string;
    publicToken?: string;
    status?: string;
    totalAmount: string | number;
    paidAmount?: string | number;
    paymentStatus: string;
    notes?: string | null;
    items?: Array<{ id?: string; quantity?: number }>;
    customer: {
      name: string;
      phone: string;
      address: string | null;
    };
  };
}

interface DeliveryPartnerOption {
  id: string;
  name: string;
  phone: string;
}

interface StatusBanner {
  tone: 'success' | 'info';
  title: string;
  subtitle: string;
  copyValue?: string;
  copyLabel?: string;
}

type DispatchTab = 'REQUESTS' | 'BILLING' | 'QUEUE';

interface PickupDispatchPageProps {
  apiBaseUrl?: string;
  storeCode?: string;
  onOpenRider?: () => void;
  onOpenPickupInPos?: (orderId: string) => void;
  onPendingCountChange?: (count: number) => void;
}

function formatSlotWindow(raw?: string | null): string {
  const up = String(raw || '').trim().toUpperCase();
  if (up === 'MORNING') return 'Morning (8 AM–12 PM)';
  if (up === 'AFTERNOON') return 'Afternoon (12–4 PM)';
  if (up === 'EVENING') return 'Evening (4–8 PM)';
  return raw || 'Scheduled';
}

function formatShortDate(raw?: string | null): string {
  if (!raw) return '';
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
}

export const PickupDispatchPage: React.FC<PickupDispatchPageProps> = ({
  storeCode,
  onOpenRider,
  onOpenPickupInPos,
  onPendingCountChange,
}) => {
  const [tab, setTab] = useState<DispatchTab>('REQUESTS');
  const [searchQuery, setSearchQuery] = useState('');
  const [inquiries, setInquiries] = useState<PickupInquiry[]>([]);
  const [tasks, setTasks] = useState<DeliveryTask[]>([]);
  const [partners, setPartners] = useState<DeliveryPartnerOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copiedBookingLink, setCopiedBookingLink] = useState(false);
  const [copiedBannerLink, setCopiedBannerLink] = useState(false);
  const [banner, setBanner] = useState<StatusBanner | null>(null);

  const onPendingCountChangeRef = useRef(onPendingCountChange);
  onPendingCountChangeRef.current = onPendingCountChange;
  const hasLoadedRef = useRef(false);
  const inFlightRef = useRef(false);
  const didAutoSelectTabRef = useRef(false);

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
      const [inqData, taskData, partnerData] = await Promise.all([
        apiFetch('/api/v1/dispatch/inquiries', {
          suppress401Log: true,
          bypassCache: true,
        }),
        apiFetch('/api/v1/dispatch/tasks', {
          suppress401Log: true,
          bypassCache: true,
        }),
        apiFetch('/api/v1/dispatch/partners', {
          suppress401Log: true,
        }).catch(() => []),
      ]);
      const nextInquiries = Array.isArray(inqData) ? (inqData as PickupInquiry[]) : [];
      const nextTasks = Array.isArray(taskData) ? (taskData as DeliveryTask[]) : [];
      setInquiries(nextInquiries);
      setTasks(nextTasks);
      setPartners(Array.isArray(partnerData) ? (partnerData as DeliveryPartnerOption[]) : []);
      hasLoadedRef.current = true;

      const pendingInqCount = nextInquiries.filter((item) => item.status === 'PENDING').length;
      onPendingCountChangeRef.current?.(pendingInqCount);

      // On first load, smartly land on the first tab that actually needs attention
      if (!didAutoSelectTabRef.current) {
        didAutoSelectTabRef.current = true;
        if (pendingInqCount > 0) {
          setTab('REQUESTS');
        } else {
          const hasBillingWork = nextTasks.some((t) => {
            if (t.type !== 'PICKUP' || t.status !== 'COMPLETED') return false;
            const st = String(t.order.status || '').toUpperCase();
            if (st === 'DELIVERED' || st === 'CANCELLED' || st === 'READY') return false;
            const hasDrop = nextTasks.some(
              (d) => d.order.id === t.order.id && d.type === 'DROP' && d.status !== 'FAILED',
            );
            return !hasDrop;
          });
          const hasActiveStops = nextTasks.some(
            (t) => t.status !== 'COMPLETED' && t.status !== 'FAILED',
          );
          if (hasBillingWork) {
            setTab('BILLING');
          } else if (hasActiveStops) {
            setTab('QUEUE');
          } else {
            setTab('REQUESTS');
          }
        }
      }
    } catch (err: any) {
      setError(err?.message || 'Failed to load dispatch queue.');
    } finally {
      inFlightRef.current = false;
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  // 1. Incoming Requests: ONLY pending requests needing approval (completed/approved live in Orders & Queue)
  const pendingRequests = useMemo(
    () => inquiries.filter((i) => i.status === 'PENDING'),
    [inquiries],
  );

  // 2. Store Action (Needs Billing / Ready for Drop):
  //    Collected PICKUP orders still in-process at the store (not yet READY, DELIVERED, or CANCELLED, and no active DROP yet)
  const storeActionOrders = useMemo(() => {
    const dropOrderIds = new Set(
      tasks
        .filter((t) => t.type === 'DROP' && t.status !== 'FAILED')
        .map((t) => t.order.id),
    );
    const seenOrders = new Set<string>();
    const list: Array<{
      task: DeliveryTask;
      itemCount: number;
      orderTotal: number;
      needsBilling: boolean;
    }> = [];

    for (const task of tasks) {
      if (task.type !== 'PICKUP' || task.status !== 'COMPLETED') continue;
      const st = String(task.order.status || '').toUpperCase();
      if (st === 'DELIVERED' || st === 'CANCELLED' || st === 'READY') continue;
      if (dropOrderIds.has(task.order.id)) continue;
      if (seenOrders.has(task.order.id)) continue;
      seenOrders.add(task.order.id);

      const itemCount =
        task.order.items?.reduce((sum, it) => sum + Number(it.quantity || 1), 0) || 0;
      const orderTotal = Math.round(Number(task.order.totalAmount || 0));
      const needsBilling = itemCount === 0 || orderTotal <= 0;
      list.push({ task, itemCount, orderTotal, needsBilling });
    }

    // Prioritize unbilled collected bags at the top
    return list.sort((a, b) => Number(b.needsBilling) - Number(a.needsBilling));
  }, [tasks]);

  // 3. Delivery Queue: ONLY active, open stops (PENDING, ASSIGNED, EN_ROUTE) — never COMPLETED or FAILED
  const activeDeliveryStops = useMemo(() => {
    const open = tasks.filter(
      (t) =>
        t.status !== 'COMPLETED' &&
        t.status !== 'FAILED' &&
        t.order.status !== 'DELIVERED' &&
        t.order.status !== 'CANCELLED',
    );
    const priority = (t: DeliveryTask) =>
      t.status === 'EN_ROUTE' ? 0 : t.type === 'DROP' ? 1 : 2;
    return open.sort((a, b) => priority(a) - priority(b));
  }, [tasks]);

  const unbilledCount = useMemo(
    () => storeActionOrders.filter((row) => row.needsBilling).length,
    [storeActionOrders],
  );

  const filteredRequests = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return pendingRequests;
    return pendingRequests.filter(
      (inq) =>
        inq.customerName.toLowerCase().includes(q) ||
        inq.customerPhone.toLowerCase().includes(q) ||
        inq.pincode.toLowerCase().includes(q) ||
        inq.addressLine.toLowerCase().includes(q),
    );
  }, [pendingRequests, searchQuery]);

  const filteredStoreActions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return storeActionOrders;
    return storeActionOrders.filter(
      ({ task }) =>
        task.order.orderNumber.toLowerCase().includes(q) ||
        task.order.customer.name.toLowerCase().includes(q) ||
        task.order.customer.phone.toLowerCase().includes(q) ||
        task.pincode.toLowerCase().includes(q) ||
        task.addressLine.toLowerCase().includes(q),
    );
  }, [storeActionOrders, searchQuery]);

  const filteredDeliveryStops = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return activeDeliveryStops;
    return activeDeliveryStops.filter(
      (task) =>
        task.order.orderNumber.toLowerCase().includes(q) ||
        task.order.customer.name.toLowerCase().includes(q) ||
        task.order.customer.phone.toLowerCase().includes(q) ||
        task.pincode.toLowerCase().includes(q) ||
        task.addressLine.toLowerCase().includes(q),
    );
  }, [activeDeliveryStops, searchQuery]);

  const handleCopyBookingLink = async () => {
    if (!storeCode) return;
    const url = `${window.location.origin}/p/${encodeURIComponent(storeCode)}`;
    await navigator.clipboard.writeText(url).catch(() => {});
    setCopiedBookingLink(true);
    setTimeout(() => setCopiedBookingLink(false), 2000);
  };

  const handleCopyBannerValue = async (val: string) => {
    await navigator.clipboard.writeText(val).catch(() => {});
    setCopiedBannerLink(true);
    setTimeout(() => setCopiedBannerLink(false), 2000);
  };

  const handleOpenInCounterPos = (orderId: string) => {
    if (onOpenPickupInPos) {
      onOpenPickupInPos(orderId);
    } else {
      window.location.href = `/?pickupOrderId=${encodeURIComponent(orderId)}`;
    }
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
      setBanner({
        tone: 'success',
        title: `Pickup approved${orderNum ? ` · ${orderNum}` : ''}`,
        subtitle: `Moved to Delivery Queue. Customer (${inq.customerName}) has been notified automatically.`,
      });
      await loadData({ silent: true });
    } catch (err: any) {
      setError(err?.message || 'Could not approve pickup request.');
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
      setBanner({
        tone: 'info',
        title: 'Pickup request declined',
        subtitle: 'Removed from incoming requests.',
      });
      await loadData({ silent: true });
    } catch (err: any) {
      setError(err?.message || 'Could not reject request.');
    } finally {
      setBusyId(null);
    }
  };

  const handleAssignPartner = async (taskId: string, riderId: string) => {
    setBusyId(taskId);
    setError(null);
    try {
      await apiFetch(`/api/v1/dispatch/tasks/${encodeURIComponent(taskId)}/assign`, {
        method: 'PATCH',
        body: JSON.stringify({ riderId: riderId || null }),
      });
      await loadData({ silent: true });
    } catch (err: any) {
      setError(err?.message || 'Could not assign delivery partner.');
    } finally {
      setBusyId(null);
    }
  };

  const handleShareSingleStopLink = async (task: DeliveryTask) => {
    setBusyId(task.id);
    setError(null);
    try {
      const res = await apiFetch(
        `/api/v1/dispatch/tasks/${encodeURIComponent(task.id)}/share-link`,
        { method: 'POST' },
      );
      const stopUrl = res?.path
        ? `${window.location.origin}${res.path}`
        : String(res?.url || '');
      if (stopUrl) {
        await navigator.clipboard.writeText(stopUrl).catch(() => {});
        setCopiedBannerLink(true);
        setTimeout(() => setCopiedBannerLink(false), 2500);
      }
      setBanner({
        tone: 'info',
        title: `24-hour partner stop link copied for ${task.order.orderNumber} (${task.type})`,
        subtitle:
          'Scoped strictly to this stop (no login required). Paste and send to your delivery partner.',
        copyValue: stopUrl,
        copyLabel: 'Copy Stop Link',
      });
    } catch (err: any) {
      setError(err?.message || 'Could not generate delivery stop link.');
    } finally {
      setBusyId(null);
    }
  };

  const handleMarkReadyForDrop = async (task: DeliveryTask) => {
    setBusyId(task.id);
    setError(null);
    try {
      await apiFetch(
        `/api/v1/dispatch/orders/${encodeURIComponent(task.order.id)}/ready`,
        {
          method: 'PATCH',
          body: JSON.stringify({ slotWindow: 'EVENING' }),
        },
      );
      setBanner({
        tone: 'success',
        title: `${task.order.orderNumber} queued for doorstep delivery`,
        subtitle: `Moved to Delivery Queue. Customer (${task.order.customer.name}) has been notified automatically.`,
      });
      await loadData({ silent: true });
    } catch (err: any) {
      setError(err?.message || 'Could not mark order ready for drop.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="max-w-[1440px] mx-auto px-3 sm:px-7 py-4 sm:py-6 space-y-4 sm:space-y-5">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl sm:text-[28px] font-extrabold text-slate-900 tracking-tight">
            Pickup &amp; Drop Dispatch
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            Action-only workbench for pending pickups, collected laundry billing, and live delivery stops.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {storeCode && (
            <button
              type="button"
              onClick={() => void handleCopyBookingLink()}
              className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700 transition"
            >
              {copiedBookingLink ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-600" />
                  <span className="text-emerald-700">Copied /p/{storeCode}</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5 text-[#4F46E5]" />
                  <span>Copy Booking Link</span>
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
            <span>Partner Run Sheet</span>
          </a>
          <button
            type="button"
            disabled={loading || refreshing}
            onClick={() => void loadData({ silent: true })}
            title="Refresh dispatch queues"
            className="p-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 disabled:opacity-60 shrink-0 transition"
          >
            <RefreshCw className={`w-4 h-4 ${loading || refreshing ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* Action-Oriented Segmented Tabs + Search */}
      <div className="bg-white border border-slate-200/80 rounded-2xl p-3 shadow-2xs flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
        <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
          <button
            type="button"
            onClick={() => setTab('REQUESTS')}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 transition tabular-nums inline-flex items-center gap-2 ${
              tab === 'REQUESTS'
                ? 'bg-[#4F46E5] text-white shadow-2xs'
                : 'bg-slate-50 text-slate-700 hover:bg-slate-100'
            }`}
          >
            <span>Incoming Requests</span>
            <span
              className={`px-1.5 py-0.5 rounded-md text-[10px] font-extrabold leading-none ${
                tab === 'REQUESTS'
                  ? 'bg-white/20 text-white'
                  : pendingRequests.length > 0
                    ? 'bg-amber-100 text-amber-800'
                    : 'bg-slate-200/80 text-slate-600'
              }`}
            >
              {pendingRequests.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setTab('BILLING')}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 transition tabular-nums inline-flex items-center gap-2 ${
              tab === 'BILLING'
                ? 'bg-[#4F46E5] text-white shadow-2xs'
                : 'bg-slate-50 text-slate-700 hover:bg-slate-100'
            }`}
          >
            <span>Store Billing &amp; Ready</span>
            <span
              className={`px-1.5 py-0.5 rounded-md text-[10px] font-extrabold leading-none ${
                tab === 'BILLING'
                  ? 'bg-white/20 text-white'
                  : unbilledCount > 0
                    ? 'bg-amber-100 text-amber-800'
                    : 'bg-slate-200/80 text-slate-600'
              }`}
            >
              {storeActionOrders.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setTab('QUEUE')}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 transition tabular-nums inline-flex items-center gap-2 ${
              tab === 'QUEUE'
                ? 'bg-[#4F46E5] text-white shadow-2xs'
                : 'bg-slate-50 text-slate-700 hover:bg-slate-100'
            }`}
          >
            <span>Delivery Queue</span>
            <span
              className={`px-1.5 py-0.5 rounded-md text-[10px] font-extrabold leading-none ${
                tab === 'QUEUE'
                  ? 'bg-white/20 text-white'
                  : activeDeliveryStops.length > 0
                    ? 'bg-indigo-100 text-[#4338CA]'
                    : 'bg-slate-200/80 text-slate-600'
              }`}
            >
              {activeDeliveryStops.length}
            </span>
          </button>
        </div>

        <div className="relative w-full lg:w-72">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={
              tab === 'REQUESTS'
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

      {error && (
        <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-700">
          {error}
        </div>
      )}

      {banner && (
        <div
          className={`p-3.5 sm:p-4 rounded-2xl border shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
            banner.tone === 'success'
              ? 'bg-emerald-50 border-emerald-200'
              : 'bg-[#EEF2FF] border-[#C7D2FE]'
          }`}
        >
          <div className="min-w-0">
            <p
              className={`text-xs sm:text-sm font-extrabold ${
                banner.tone === 'success' ? 'text-emerald-950' : 'text-slate-900'
              }`}
            >
              {banner.title}
            </p>
            <p
              className={`text-xs mt-0.5 ${
                banner.tone === 'success' ? 'text-emerald-800' : 'text-slate-600'
              }`}
            >
              {banner.subtitle}
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {banner.copyValue && (
              <button
                type="button"
                onClick={() => void handleCopyBannerValue(banner.copyValue!)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-slate-800 text-xs font-bold transition"
              >
                {copiedBannerLink ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-600" />
                    <span className="text-emerald-700">Copied</span>
                  </>
                ) : (
                  <>
                    <Link2 className="w-3.5 h-3.5 text-[#4F46E5]" />
                    <span>{banner.copyLabel || 'Copy Link'}</span>
                  </>
                )}
              </button>
            )}
            <button
              type="button"
              aria-label="Dismiss notice"
              onClick={() => setBanner(null)}
              className="p-1.5 rounded-lg text-slate-500 hover:bg-white/70 transition"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Main Content */}
      {loading ? (
        <div className="space-y-3">
          {[1, 2].map((n) => (
            <div
              key={n}
              className="bg-white rounded-2xl border border-slate-200/80 p-5 animate-pulse flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-2xs"
            >
              <div className="space-y-2 flex-1">
                <div className="h-4 w-44 bg-slate-200 rounded" />
                <div className="h-3 w-72 bg-slate-100 rounded" />
              </div>
              <div className="h-9 w-32 bg-slate-200 rounded-xl" />
            </div>
          ))}
        </div>
      ) : tab === 'REQUESTS' ? (
        /* TAB 1: INCOMING REQUESTS (PENDING ONLY) */
        <div className="space-y-3">
          {filteredRequests.length === 0 ? (
            <div className="bg-white rounded-2xl border border-slate-200/80 p-10 text-center shadow-2xs space-y-2">
              <div className="w-11 h-11 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center mx-auto">
                <CheckCircle2 className="w-5 h-5" />
              </div>
              <p className="text-sm font-extrabold text-slate-900">
                {pendingRequests.length === 0
                  ? 'All caught up — no pending pickup requests'
                  : 'No pending requests match your search'}
              </p>
              <p className="text-xs text-slate-500 max-w-md mx-auto">
                Approved and completed doorstep orders move automatically to Delivery Queue and Orders &amp; Racks.
              </p>
            </div>
          ) : (
            filteredRequests.map((inq) => {
              const dateLabel = formatShortDate(inq.preferredDate);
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
                      <span className="px-2 py-0.5 rounded-md bg-amber-50 text-amber-800 border border-amber-200 text-[10px] font-bold uppercase tracking-wide">
                        Needs Approval
                      </span>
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
                        {formatSlotWindow(inq.slotWindow)}
                      </span>
                    </p>
                    {inq.notes && (
                      <p className="text-xs text-slate-500 italic">Note: {inq.notes}</p>
                    )}
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      disabled={busyId === inq.id}
                      onClick={() => void handleReject(inq.id)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-white border border-slate-200 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700 disabled:opacity-60 text-slate-600 text-xs font-bold transition"
                    >
                      <XCircle className="w-3.5 h-3.5" />
                      <span>Decline</span>
                    </button>
                    <button
                      type="button"
                      disabled={busyId === inq.id}
                      onClick={() => void handleApprove(inq)}
                      className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#4F46E5] hover:bg-[#4338CA] disabled:opacity-60 text-white text-xs font-bold shadow-xs transition"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Approve Pickup</span>
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      ) : tab === 'BILLING' ? (
        /* TAB 2: COLLECTED AT STORE — NEEDS BILLING IN POS OR READY FOR DROP */
        <div className="space-y-3">
          {filteredStoreActions.length === 0 ? (
            <div className="bg-white rounded-2xl border border-slate-200/80 p-10 text-center shadow-2xs space-y-2">
              <div className="w-11 h-11 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center mx-auto">
                <ClipboardList className="w-5 h-5" />
              </div>
              <p className="text-sm font-extrabold text-slate-900">
                {storeActionOrders.length === 0
                  ? 'No collected pickups waiting for billing'
                  : 'No orders match your search'}
              </p>
              <p className="text-xs text-slate-500 max-w-md mx-auto">
                Once a delivery partner collects laundry from a customer, the order appears here for Counter POS billing and dispatch.
              </p>
            </div>
          ) : (
            filteredStoreActions.map(({ task, itemCount, orderTotal, needsBilling }) => (
              <div
                key={task.id}
                className="bg-white rounded-2xl border border-slate-200/80 hover:border-slate-300 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-2xs transition"
              >
                <div className="space-y-1.5 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    {task.order.publicToken ? (
                      <a
                        href={`/track/${encodeURIComponent(task.order.publicToken)}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-sm font-extrabold text-[#4338CA] hover:underline tabular-nums"
                      >
                        <span>{task.order.orderNumber}</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    ) : (
                      <span className="text-sm font-extrabold text-slate-900 tabular-nums">
                        {task.order.orderNumber}
                      </span>
                    )}

                    {needsBilling ? (
                      <span className="px-2 py-0.5 rounded-md bg-amber-50 border border-amber-200 text-amber-800 text-[10px] font-bold uppercase tracking-wide">
                        Needs Billing
                      </span>
                    ) : (
                      <span className="px-2 py-0.5 rounded-md bg-slate-100 border border-slate-200 text-slate-700 text-[10px] font-bold tabular-nums">
                        {itemCount} pcs · ₹{orderTotal}
                      </span>
                    )}
                  </div>

                  <p className="text-xs text-slate-800 font-semibold tabular-nums">
                    {task.order.customer.name} · +91 {task.order.customer.phone}
                  </p>
                  <p className="text-xs text-slate-500 flex items-center gap-1.5">
                    <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    <span>
                      {task.addressLine} ({task.pincode})
                    </span>
                  </p>
                  {(task.proofPhotoKey || task.notes || task.order.notes) && (
                    <div className="mt-1.5 flex items-center gap-2.5 flex-wrap">
                      {task.proofPhotoKey && (
                        <a
                          href={task.proofPhotoKey}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 px-2 py-1 rounded-lg bg-slate-50 border border-slate-200 hover:border-[#C7D2FE] hover:bg-[#EEF2FF]/50 text-[11px] font-bold text-[#4338CA] transition"
                        >
                          <img
                            src={task.proofPhotoKey}
                            alt="Pickup bag proof"
                            className="w-6 h-6 rounded object-cover border border-slate-200"
                          />
                          <Camera className="w-3 h-3" />
                          <span>Bag Proof</span>
                        </a>
                      )}
                      {(task.notes || task.order.notes) && (
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-50 border border-slate-200/80 text-[11px] font-medium text-slate-700">
                          <FileText className="w-3 h-3 text-[#4F46E5] shrink-0" />
                          <span className="line-clamp-1">{task.notes || task.order.notes}</span>
                        </span>
                      )}
                    </div>
                  )}
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {needsBilling ? (
                    <button
                      type="button"
                      disabled={busyId === task.id}
                      onClick={() => handleOpenInCounterPos(task.order.id)}
                      className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#4F46E5] hover:bg-[#4338CA] text-white text-xs font-bold shadow-xs transition"
                    >
                      <ClipboardList className="w-3.5 h-3.5" />
                      <span>Bill in POS</span>
                    </button>
                  ) : (
                    <>
                      <button
                        type="button"
                        disabled={busyId === task.id}
                        onClick={() => handleOpenInCounterPos(task.order.id)}
                        className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-bold transition"
                      >
                        <span>Edit Bill</span>
                      </button>
                      <button
                        type="button"
                        disabled={busyId === task.id}
                        onClick={() => void handleMarkReadyForDrop(task)}
                        className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs font-bold shadow-xs transition"
                      >
                        <PackageCheck className="w-3.5 h-3.5" />
                        <span>Ready for Drop</span>
                      </button>
                    </>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      ) : (
        /* TAB 3: ACTIVE DELIVERY QUEUE ONLY (NO COMPLETED/DELIVERED CLUTTER) */
        <div className="space-y-3">
          {filteredDeliveryStops.length === 0 ? (
            <div className="bg-white rounded-2xl border border-slate-200/80 p-10 text-center shadow-2xs space-y-2">
              <div className="w-11 h-11 rounded-2xl bg-[#EEF2FF] text-[#4F46E5] flex items-center justify-center mx-auto">
                <Truck className="w-5 h-5" />
              </div>
              <p className="text-sm font-extrabold text-slate-900">
                {activeDeliveryStops.length === 0
                  ? 'No active pickup or drop stops right now'
                  : 'No active stops match your search'}
              </p>
              <p className="text-xs text-slate-500 max-w-md mx-auto">
                Only live stops awaiting pickup or doorstep delivery appear here. Completed orders are tracked in Orders &amp; Racks.
              </p>
            </div>
          ) : (
            filteredDeliveryStops.map((task) => {
              const isDrop = task.type === 'DROP';
              const isEnRoute = task.status === 'EN_ROUTE';
              const due = Math.max(
                0,
                Math.round(Number(task.order.totalAmount || 0) - Number(task.order.paidAmount || 0)),
              );
              const mapsUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
                `${task.addressLine}, ${task.pincode}`,
              )}`;

              return (
                <div
                  key={task.id}
                  className="bg-white rounded-2xl border border-slate-200/80 hover:border-slate-300 p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 shadow-2xs transition"
                >
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span
                        className={`px-2 py-0.5 rounded-md text-[10px] font-extrabold uppercase tracking-wider border ${
                          isDrop
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            : 'bg-[#EEF2FF] text-[#4338CA] border-[#C7D2FE]'
                        }`}
                      >
                        {isDrop ? 'Drop' : 'Pickup'}
                      </span>

                      {task.order.publicToken ? (
                        <a
                          href={`/track/${encodeURIComponent(task.order.publicToken)}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-sm font-extrabold text-slate-900 hover:text-[#4338CA] tabular-nums"
                        >
                          <span>{task.order.orderNumber}</span>
                          <ExternalLink className="w-3 h-3 text-slate-400" />
                        </a>
                      ) : (
                        <span className="text-sm font-extrabold text-slate-900 tabular-nums">
                          {task.order.orderNumber}
                        </span>
                      )}

                      <span
                        className={`px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wide ${
                          isEnRoute
                            ? 'bg-amber-50 text-amber-800 border border-amber-200'
                            : 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        {isEnRoute ? 'Partner En Route' : 'Awaiting Partner'}
                      </span>

                      {isDrop && (
                        <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-800 text-[10px] font-bold tabular-nums">
                          {due > 0 ? `Collect ₹${due}` : 'Paid'}
                        </span>
                      )}
                    </div>

                    <p className="text-xs text-slate-800 font-semibold tabular-nums">
                      {task.order.customer.name} · +91 {task.order.customer.phone}
                    </p>
                    <p className="text-xs text-slate-500 flex items-center gap-1.5 flex-wrap">
                      <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <span>
                        {task.addressLine} ({task.pincode}) · {formatSlotWindow(task.slotWindow)}
                      </span>
                    </p>
                  </div>

                  <div className="flex items-center gap-2 flex-wrap shrink-0">
                    {partners.length > 0 && (
                      <div className="inline-flex items-center gap-1.5 px-2.5 py-2 rounded-xl border border-slate-200 bg-slate-50">
                        <UserCheck className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        <select
                          aria-label={`Assign delivery partner for ${task.order.orderNumber}`}
                          disabled={busyId === task.id}
                          value={task.riderId || ''}
                          onChange={(e) => void handleAssignPartner(task.id, e.target.value)}
                          className="bg-transparent text-xs font-semibold text-slate-700 focus:outline-none"
                        >
                          <option value="">Any Partner</option>
                          {partners.map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.name}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}

                    <a
                      href={mapsUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-bold transition"
                    >
                      <MapPin className="w-3.5 h-3.5 text-[#4F46E5]" />
                      <span>Maps</span>
                    </a>

                    <button
                      type="button"
                      disabled={busyId === task.id}
                      onClick={() => void handleShareSingleStopLink(task)}
                      className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#4F46E5] hover:bg-[#4338CA] disabled:opacity-60 text-white text-xs font-bold shadow-xs transition"
                    >
                      <Share2 className="w-3.5 h-3.5" />
                      <span>Copy Stop Link</span>
                    </button>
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
