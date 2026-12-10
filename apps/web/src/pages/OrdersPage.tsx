import React, { useEffect, useMemo, useState } from 'react';
import {
  Search,
  RefreshCw,
  Phone,
  Calendar,
  ExternalLink,
  MessageSquare,
  CheckCircle2,
  Clock,
  PackageCheck,
  Tag,
} from 'lucide-react';
import { apiFetch } from '../lib/apiClient';
import { toast } from '../components/Toast';

export type OrderStatusFilter =
  | 'ALL_ACTIVE'
  | 'IN_PROCESS'
  | 'READY'
  | 'DELIVERED'
  | 'CANCELLED';

interface OrdersPageProps {
  tenant: any;
  initialStatusFilter?: OrderStatusFilter;
  onNavigate?: (path: string) => void;
}

const RACK_OPTIONS = ['Rack A-1', 'Rack A-2', 'Rack B-1', 'Rack B-2', 'Rack C-1'];

function formatCurrency(val: number): string {
  return `₹${Math.round(Number(val) || 0).toLocaleString('en-IN')}`;
}

export const OrdersPage: React.FC<OrdersPageProps> = ({
  tenant,
  initialStatusFilter = 'ALL_ACTIVE',
}) => {
  const [orders, setOrders] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [statusFilter, setStatusFilter] = useState<OrderStatusFilter>(initialStatusFilter);
  const [searchQuery, setSearchQuery] = useState('');
  const [busyOrderId, setBusyOrderId] = useState<string | null>(null);

  const loadOrders = async (isManual = false) => {
    if (isManual) setRefreshing(true);
    else setLoading(true);
    try {
      const res = await apiFetch('/api/v1/orders');
      const list = Array.isArray(res) ? res : res?.orders || res?.data || [];
      setOrders(list);
    } catch (err: any) {
      toast.error('Could Not Load Orders', err?.message || 'Please try again.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    loadOrders(false);
  }, []);

  useEffect(() => {
    setStatusFilter(initialStatusFilter);
  }, [initialStatusFilter]);

  const counts = useMemo(() => {
    let active = 0;
    let inProcess = 0;
    let ready = 0;
    let delivered = 0;
    let cancelled = 0;

    for (const o of orders) {
      const st = String(o.status || 'IN_PROCESS').toUpperCase();
      if (st === 'CANCELLED') {
        cancelled += 1;
      } else if (st === 'DELIVERED') {
        delivered += 1;
      } else {
        active += 1;
        if (st === 'READY' || st === 'READY_ON_RACK') ready += 1;
        else inProcess += 1;
      }
    }

    return { active, inProcess, ready, delivered, cancelled };
  }, [orders]);

  const filteredOrders = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return orders.filter((o) => {
      const st = String(o.status || 'IN_PROCESS').toUpperCase();
      const isReady = st === 'READY' || st === 'READY_ON_RACK';
      const isDelivered = st === 'DELIVERED';
      const isCancelled = st === 'CANCELLED';
      const isActive = !isDelivered && !isCancelled;

      let matchesStatus = true;
      if (statusFilter === 'ALL_ACTIVE') matchesStatus = isActive;
      else if (statusFilter === 'IN_PROCESS') matchesStatus = isActive && !isReady;
      else if (statusFilter === 'READY') matchesStatus = isActive && isReady;
      else if (statusFilter === 'DELIVERED') matchesStatus = isDelivered;
      else if (statusFilter === 'CANCELLED') matchesStatus = isCancelled;

      if (!matchesStatus) return false;
      if (!q) return true;

      const orderNum = String(o.orderNumber || '').toLowerCase();
      const custName = String(o.customer?.name || o.customerName || '').toLowerCase();
      const custPhone = String(o.customer?.phone || o.customerPhone || '').toLowerCase();
      const rack = String(o.rackLocation || o.rackNumber || '').toLowerCase();

      return (
        orderNum.includes(q) ||
        custName.includes(q) ||
        custPhone.includes(q) ||
        rack.includes(q)
      );
    });
  }, [orders, statusFilter, searchQuery]);

  const handleAssignRack = async (order: any, nextRack: string) => {
    setBusyOrderId(order.id);
    try {
      await apiFetch(`/api/v1/orders/${order.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          rackLocation: nextRack,
          status: 'READY',
        }),
      });
      setOrders((prev) =>
        prev.map((row) =>
          row.id === order.id ? { ...row, rackLocation: nextRack, status: 'READY' } : row,
        ),
      );
      toast.success('Rack Assigned', `Order ${order.orderNumber} marked Ready on ${nextRack}.`);
    } catch (err: any) {
      toast.error('Rack Update Failed', err?.message || 'Could not update rack.');
    } finally {
      setBusyOrderId(null);
    }
  };

  const handleCollectAndDeliver = async (order: any) => {
    const total = Number(order.totalAmount || 0);
    setBusyOrderId(order.id);
    try {
      await apiFetch(`/api/v1/orders/${order.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          status: 'DELIVERED',
          paidAmount: total,
        }),
      });
      setOrders((prev) =>
        prev.map((row) =>
          row.id === order.id ? { ...row, status: 'DELIVERED', paidAmount: total } : row,
        ),
      );
      toast.success('Order Delivered', `${order.orderNumber} marked as delivered.`);
    } catch (err: any) {
      toast.error('Delivery Update Failed', err?.message || 'Please try again.');
    } finally {
      setBusyOrderId(null);
    }
  };

  const handleResendWhatsapp = async (order: any) => {
    setBusyOrderId(order.id);
    try {
      await apiFetch(`/api/v1/orders/${order.id}/notify-whatsapp`, {
        method: 'POST',
      });
      toast.success(
        'WhatsApp Queued',
        `Receipt sent to ${order.customer?.phone || order.customerPhone}.`,
      );
    } catch (err: any) {
      toast.error('WhatsApp Failed', err?.message || 'Could not queue WhatsApp receipt.');
    } finally {
      setBusyOrderId(null);
    }
  };

  const filterPills: Array<{ id: OrderStatusFilter; label: string; count: number }> = [
    { id: 'ALL_ACTIVE', label: 'All Active', count: counts.active },
    { id: 'IN_PROCESS', label: 'In Process', count: counts.inProcess },
    { id: 'READY', label: 'Ready on Rack', count: counts.ready },
    { id: 'DELIVERED', label: 'Delivered', count: counts.delivered },
    { id: 'CANCELLED', label: 'Cancelled', count: counts.cancelled },
  ];

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-6">
      {/* Header + Search */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
            Orders &amp; Rack Tracking
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            Track garment progress, assign rack locations, and collect pickup payments.
          </p>
        </div>

        <div className="flex items-center gap-2.5 w-full lg:w-auto">
          <div className="relative flex-1 lg:w-72">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search order #, phone, name, or rack..."
              className="w-full pl-9 pr-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-500"
            />
          </div>

          <button
            type="button"
            onClick={() => loadOrders(true)}
            disabled={refreshing}
            className="p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-50 transition shrink-0"
            aria-label="Refresh orders"
          >
            <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* Status Filter Pills */}
      <div className="flex items-center gap-2 overflow-x-auto [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none] pb-1">
        {filterPills.map((pill) => {
          const active = statusFilter === pill.id;
          return (
            <button
              key={pill.id}
              type="button"
              onClick={() => setStatusFilter(pill.id)}
              className={`px-3.5 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition shrink-0 tabular-nums ${
                active
                  ? 'bg-slate-900 dark:bg-indigo-600 text-white shadow-2xs'
                  : 'bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:border-slate-300'
              }`}
            >
              {pill.label} ({pill.count})
            </button>
          );
        })}
      </div>

      {/* Orders List */}
      {loading ? (
        <div className="space-y-4">
          {[1, 2, 3].map((n) => (
            <div
              key={n}
              className="h-36 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 animate-pulse"
            />
          ))}
        </div>
      ) : filteredOrders.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-3xl p-12 text-center space-y-2">
          <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">
            No orders match this view
          </p>
          <p className="text-xs text-slate-500">
            Try switching filter pills or clearing the search box.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {filteredOrders.map((order) => {
            const st = String(order.status || 'IN_PROCESS').toUpperCase();
            const isDelivered = st === 'DELIVERED';
            const isReady = st === 'READY' || st === 'READY_ON_RACK' || isDelivered;
            const total = Number(order.totalAmount || 0);
            const paid = Number(order.paidAmount || 0);
            const balance = Math.max(0, total - paid);
            const rackLabel = order.rackLocation || order.rackNumber || 'Unassigned';
            const customerName = order.customer?.name || order.customerName || 'Customer';
            const customerPhone = order.customer?.phone || order.customerPhone || '';
            const dueDateText = order.expectedDeliveryAt
              ? new Date(order.expectedDeliveryAt).toLocaleDateString('en-GB')
              : '—';

            const itemsList: any[] = Array.isArray(order.items) ? order.items : [];
            const isBusy = busyOrderId === order.id;

            return (
              <div
                key={order.id}
                className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-3xl p-5 sm:p-6 shadow-2xs space-y-4"
              >
                {/* Top Lifecycle Progress Strip */}
                <div className="grid grid-cols-3 gap-2 text-[11px] font-semibold">
                  <div className="flex items-center gap-2 text-emerald-700 dark:text-emerald-400">
                    <span className="w-5 h-5 rounded-full bg-emerald-100 dark:bg-emerald-950 flex items-center justify-center shrink-0">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                    </span>
                    <span className="truncate">In Process</span>
                    <span className="hidden sm:block flex-1 h-0.5 bg-emerald-200 dark:bg-emerald-900 rounded-full" />
                  </div>

                  <div
                    className={`flex items-center gap-2 ${
                      isReady
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : 'text-amber-700 dark:text-amber-400'
                    }`}
                  >
                    <span
                      className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 ${
                        isReady
                          ? 'bg-emerald-100 dark:bg-emerald-950'
                          : 'bg-amber-100 dark:bg-amber-950'
                      }`}
                    >
                      {isReady ? (
                        <CheckCircle2 className="w-3.5 h-3.5" />
                      ) : (
                        <Clock className="w-3.5 h-3.5" />
                      )}
                    </span>
                    <span className="truncate">
                      {isReady ? `Ready · ${rackLabel}` : 'Ready on Rack'}
                    </span>
                    <span
                      className={`hidden sm:block flex-1 h-0.5 rounded-full ${
                        isDelivered
                          ? 'bg-emerald-200 dark:bg-emerald-900'
                          : 'bg-slate-200 dark:bg-slate-800'
                      }`}
                    />
                  </div>

                  <div
                    className={`flex items-center justify-end gap-2 ${
                      isDelivered
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : 'text-slate-400'
                    }`}
                  >
                    <span
                      className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 ${
                        isDelivered
                          ? 'bg-emerald-100 dark:bg-emerald-950'
                          : 'bg-slate-100 dark:bg-slate-800'
                      }`}
                    >
                      <PackageCheck className="w-3.5 h-3.5" />
                    </span>
                    <span>Delivered</span>
                  </div>
                </div>

                {/* Main Card Body: Left Order & Garments, Right Amounts & Actions */}
                <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4 pt-1">
                  <div className="space-y-2.5 min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-extrabold text-slate-900 dark:text-white tabular-nums">
                        {order.orderNumber}
                      </span>

                      {order.publicToken && (
                        <button
                          type="button"
                          onClick={() => window.open(`/track/${order.publicToken}`, '_blank')}
                          className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 text-[11px] font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1"
                        >
                          <span>Customer Slip &amp; QR</span>
                          <ExternalLink className="w-3 h-3" />
                        </button>
                      )}

                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleResendWhatsapp(order)}
                        className="px-2.5 py-1 rounded-lg border border-emerald-200 dark:border-emerald-900 bg-emerald-50/70 dark:bg-emerald-950/40 hover:bg-emerald-100 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300 inline-flex items-center gap-1"
                      >
                        <MessageSquare className="w-3 h-3" />
                        <span>Resend WhatsApp</span>
                      </button>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600 dark:text-slate-300">
                      <span className="font-semibold text-slate-800 dark:text-slate-100">
                        {customerName}
                      </span>
                      {customerPhone && (
                        <span className="inline-flex items-center gap-1 tabular-nums text-slate-500">
                          <Phone className="w-3 h-3" />
                          {customerPhone}
                        </span>
                      )}
                      <span className="inline-flex items-center gap-1 tabular-nums text-slate-500">
                        <Calendar className="w-3 h-3" />
                        Due: {dueDateText}
                      </span>
                    </div>

                    {/* Itemized Garment Chips */}
                    {itemsList.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 pt-0.5">
                        {itemsList.map((item: any, idx: number) => {
                          const label =
                            item.service?.itemName ||
                            item.service?.name ||
                            item.garmentName ||
                            'Garment';
                          const qty = Number(item.quantity || 1);
                          const unit = Number(item.unitPrice || 0);
                          return (
                            <span
                              key={item.id || idx}
                              className="px-2.5 py-1 rounded-lg bg-slate-50 dark:bg-slate-800/80 border border-slate-200/70 dark:border-slate-700/70 text-[11px] text-slate-600 dark:text-slate-300 tabular-nums"
                            >
                              <strong className="font-semibold text-slate-800 dark:text-slate-100">
                                {qty} × {label}
                              </strong>{' '}
                              ({formatCurrency(unit)} = {formatCurrency(qty * unit)})
                            </span>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {/* Right Summary & Action Column */}
                  <div className="flex flex-row lg:flex-col items-center lg:items-end justify-between gap-3 shrink-0 pt-2 lg:pt-0 border-t lg:border-t-0 border-slate-100 dark:border-slate-800">
                    <div className="text-left lg:text-right tabular-nums">
                      <p className="text-base font-extrabold text-slate-900 dark:text-white">
                        {formatCurrency(total)}
                      </p>
                      {isDelivered || balance <= 0 ? (
                        <p className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                          Paid {formatCurrency(total)} · Paid in Full
                        </p>
                      ) : (
                        <p className="text-[11px] font-semibold text-slate-500 tabular-nums">
                          Paid {formatCurrency(paid)} ·{' '}
                          <span className="text-rose-600 dark:text-rose-400">
                            Balance {formatCurrency(balance)}
                          </span>
                        </p>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center justify-end gap-2">
                      {!isDelivered && (
                        <label className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-[11px] font-semibold text-slate-700 dark:text-slate-200">
                          <Tag className="w-3 h-3 text-indigo-600" />
                          <select
                            value={rackLabel === 'Unassigned' ? '' : rackLabel}
                            disabled={isBusy}
                            onChange={(e) => {
                              if (e.target.value) handleAssignRack(order, e.target.value);
                            }}
                            className="bg-transparent focus:outline-none cursor-pointer"
                            aria-label={`Assign rack for ${order.orderNumber}`}
                          >
                            <option value="">Rack</option>
                            {RACK_OPTIONS.map((r) => (
                              <option key={r} value={r}>
                                {r}
                              </option>
                            ))}
                          </select>
                        </label>
                      )}

                      {isDelivered ? (
                        <span className="px-3 py-1.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 text-xs font-bold inline-flex items-center gap-1">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Delivered
                        </span>
                      ) : (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleCollectAndDeliver(order)}
                          className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-2xs transition disabled:opacity-50 tabular-nums"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          {balance > 0
                            ? `Collect ${formatCurrency(balance)} & Deliver`
                            : 'Mark Delivered'}
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};