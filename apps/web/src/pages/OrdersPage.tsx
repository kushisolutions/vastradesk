import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Search,
  RefreshCw,
  Phone,
  Calendar,
  Printer,
  MessageCircle,
  CheckCircle2,
  PackageCheck,
  Truck,
  XCircle,
  Loader2,
  X,
  IndianRupee,
} from 'lucide-react';
import { apiFetch } from '../lib/apiClient';
import { GarmentIcon } from '../components/GarmentIcon';
import { UpiQrCode } from '../components/UpiQrCode';

export type OrderStatusFilter =
  | 'ALL_ACTIVE'
  | 'IN_PROCESS'
  | 'READY_FOR_PICKUP'
  | 'DELIVERED'
  | 'CANCELLED';

interface OrdersPageProps {
  tenant?: any;
  initialStatusFilter?: OrderStatusFilter;
  onNavigate?: (path: string) => void;
}

interface OrderLineItem {
  id: string;
  quantity: number;
  unitPrice: number;
  itemNotes?: string | null;
  damagePhotoUrl?: string | null;
  service?: {
    id?: string;
    name?: string;
    itemName?: string;
    serviceType?: string;
    category?: string;
  } | null;
}

interface OrderRecord {
  id: string;
  orderNumber: string;
  status: string;
  rackLocation?: string | null;
  totalAmount: number;
  paidAmount: number;
  advanceMode?: string | null;
  expressDelivery?: boolean;
  expectedDeliveryAt?: string | null;
  createdAt?: string;
  publicToken?: string;
  notes?: string | null;
  customer?: {
    id?: string;
    name?: string;
    phone?: string;
  } | null;
  items?: OrderLineItem[];
}

const RACK_OPTIONS = ['A-1', 'A-2', 'B-1', 'B-2', 'C-1', 'C-2', 'H-1', 'H-2'];

function normalizeStatus(raw?: string): string {
  const s = String(raw || '').toUpperCase();
  if (s === 'READY' || s === 'READY_ON_RACK') return 'READY_FOR_PICKUP';
  return s || 'IN_PROCESS';
}

function formatShortDate(raw?: string | null): string {
  if (!raw) return '—';
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}

function parseItemChip(item: OrderLineItem) {
  const notes = String(item.itemNotes || '').trim();
  const svcName = String(item.service?.serviceType || '').trim();
  const rawGarment =
    notes.split('·')[0]?.trim() ||
    item.service?.itemName ||
    item.service?.name ||
    'Garment';
  const labelService =
    notes.split('·')[1]?.trim() || svcName || '';
  const qty = Number(item.quantity) || 1;
  const unitPrice = Number(item.unitPrice ?? item.service?.basePrice ?? 0);
  const lineTotal = qty * unitPrice;

  return {
    id: item.id,
    qty,
    unitPrice,
    lineTotal,
    garmentName: rawGarment,
    serviceName: labelService,
    categoryName: item.service?.category || '',
  };
}

export const OrdersPage: React.FC<OrdersPageProps> = ({
  tenant,
  initialStatusFilter = 'ALL_ACTIVE',
  onNavigate,
}) => {
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [statusFilter, setStatusFilter] = useState<OrderStatusFilter>(initialStatusFilter);
  const [searchQuery, setSearchQuery] = useState('');

  const [busyOrderId, setBusyOrderId] = useState<string | null>(null);
  const [checkoutOrder, setCheckoutOrder] = useState<OrderRecord | null>(null);
  const [collectAmount, setCollectAmount] = useState<string>('');
  const [collectMode, setCollectMode] = useState<'CASH' | 'UPI'>('UPI');
  const [completingPickup, setCompletingPickup] = useState(false);

  useEffect(() => {
    setStatusFilter(initialStatusFilter);
  }, [initialStatusFilter]);

  const fetchOrders = useCallback(async (isManualRefresh = false) => {
    if (isManualRefresh) setRefreshing(true);
    else setLoading(true);
    try {
      const res = await apiFetch('/api/v1/orders').catch(() => []);
      const list = Array.isArray(res) ? res : res?.orders || res?.data || [];
      setOrders(Array.isArray(list) ? list : []);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetchOrders(false);
  }, [fetchOrders]);

  const counts = useMemo(() => {
    let inProcess = 0;
    let ready = 0;
    let delivered = 0;
    let cancelled = 0;

    for (const o of orders) {
      const st = normalizeStatus(o.status);
      if (st === 'DELIVERED') delivered++;
      else if (st === 'CANCELLED') cancelled++;
      else if (st === 'READY_FOR_PICKUP') ready++;
      else inProcess++;
    }

    return {
      allActive: inProcess + ready,
      inProcess,
      ready,
      delivered,
      cancelled,
    };
  }, [orders]);

  const filteredOrders = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return orders.filter((o) => {
      const st = normalizeStatus(o.status);
      if (statusFilter === 'ALL_ACTIVE' && (st === 'DELIVERED' || st === 'CANCELLED')) {
        return false;
      }
      if (statusFilter === 'IN_PROCESS' && st !== 'IN_PROCESS') return false;
      if (statusFilter === 'READY_FOR_PICKUP' && st !== 'READY_FOR_PICKUP') return false;
      if (statusFilter === 'DELIVERED' && st !== 'DELIVERED') return false;
      if (statusFilter === 'CANCELLED' && st !== 'CANCELLED') return false;

      if (!q) return true;
      const numMatch = String(o.orderNumber || '').toLowerCase().includes(q);
      const nameMatch = String(o.customer?.name || '').toLowerCase().includes(q);
      const phoneMatch = String(o.customer?.phone || '').toLowerCase().includes(q);
      const rackMatch = String(o.rackLocation || '').toLowerCase().includes(q);
      return numMatch || nameMatch || phoneMatch || rackMatch;
    });
  }, [orders, statusFilter, searchQuery]);

  const handleAssignRack = async (order: OrderRecord, nextRack: string) => {
    setBusyOrderId(order.id);
    try {
      const updated = await apiFetch(`/api/v1/orders/${order.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          rackLocation: nextRack || null,
          ...(nextRack && normalizeStatus(order.status) === 'IN_PROCESS'
            ? { status: 'READY_FOR_PICKUP' }
            : {}),
        }),
      });
      const rec = updated?.order || updated;
      setOrders((prev) =>
        prev.map((row) => (row.id === order.id ? { ...row, ...rec } : row)),
      );
    } catch (err: any) {
      alert(err?.message || 'Could not update rack assignment.');
    } finally {
      setBusyOrderId(null);
    }
  };

  const handleResendWhatsApp = async (order: OrderRecord) => {
    setBusyOrderId(order.id);
    try {
      await apiFetch(`/api/v1/orders/${order.id}/resend-whatsapp`, {
        method: 'POST',
      });
      alert(`WhatsApp update sent for ${order.orderNumber}.`);
    } catch (err: any) {
      alert(err?.message || 'Could not send WhatsApp update.');
    } finally {
      setBusyOrderId(null);
    }
  };

  const openDeliverModal = (order: OrderRecord) => {
    const total = Number(order.totalAmount || 0);
    const paid = Number(order.paidAmount || 0);
    const due = Math.max(0, total - paid);
    setCheckoutOrder(order);
    setCollectAmount(String(due));
    setCollectMode('UPI');
  };

  const handleConfirmDeliver = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!checkoutOrder) return;

    const total = Number(checkoutOrder.totalAmount || 0);
    const paid = Number(checkoutOrder.paidAmount || 0);
    const due = Math.max(0, total - paid);
    const extraPaid = Math.min(due, Math.max(0, Number(collectAmount) || 0));

    setCompletingPickup(true);
    try {
      const updated = await apiFetch(`/api/v1/orders/${checkoutOrder.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          status: 'DELIVERED',
          paidAmount: paid + extraPaid,
          paymentMode: collectMode,
        }),
      });
      const rec = updated?.order || updated;
      setOrders((prev) =>
        prev.map((row) => (row.id === checkoutOrder.id ? { ...row, ...rec } : row)),
      );
      setCheckoutOrder(null);
    } catch (err: any) {
      alert(err?.message || 'Could not complete delivery.');
    } finally {
      setCompletingPickup(false);
    }
  };

  const filterTabs: Array<{
    key: OrderStatusFilter;
    label: string;
    count: number;
  }> = [
    { key: 'ALL_ACTIVE', label: 'All Active', count: counts.allActive },
    { key: 'IN_PROCESS', label: 'In Process', count: counts.inProcess },
    { key: 'READY_FOR_PICKUP', label: 'Ready on Rack', count: counts.ready },
    { key: 'DELIVERED', label: 'Delivered', count: counts.delivered },
    { key: 'CANCELLED', label: 'Cancelled', count: counts.cancelled },
  ];

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-7 py-6 space-y-5">
      {/* Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl sm:text-[28px] font-extrabold text-slate-900 tracking-tight">
            Orders &amp; Rack Tracking
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            Track garment progress, assign rack locations, and collect pickup payments.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="relative w-full sm:w-72">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search order #, phone, name, or rack..."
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

          <button
            type="button"
            onClick={() => fetchOrders(true)}
            disabled={refreshing}
            title="Refresh Orders"
            className="p-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 shrink-0 transition"
          >
            <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* Status Filter Pills */}
      <div className="flex flex-wrap items-center gap-2">
        {filterTabs.map((tab) => {
          const active = statusFilter === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => setStatusFilter(tab.key)}
              className={`px-3.5 py-1.5 rounded-full text-xs font-bold border transition tabular-nums ${
                active
                  ? 'bg-[#161B2E] text-white border-[#161B2E] shadow-2xs'
                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
              }`}
            >
              {tab.label} ({tab.count})
            </button>
          );
        })}
      </div>

      {/* Orders List */}
      {loading ? (
        <div className="space-y-4">
          {[1, 2].map((n) => (
            <div key={n} className="h-44 rounded-3xl bg-slate-100 animate-pulse" />
          ))}
        </div>
      ) : filteredOrders.length === 0 ? (
        <div className="bg-white border border-slate-200/80 rounded-3xl p-10 text-center space-y-1">
          <p className="text-sm font-bold text-slate-800">No matching orders found</p>
          <p className="text-xs text-slate-400">
            Try switching status filters or clearing your search query.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {filteredOrders.map((order) => {
            const st = normalizeStatus(order.status);
            const isReady = st === 'READY_FOR_PICKUP';
            const isDelivered = st === 'DELIVERED';
            const isCancelled = st === 'CANCELLED';
            const totalAmount = Number(order.totalAmount || 0);
            const paidAmount = Number(order.paidAmount || 0);
            const balanceDue = Math.max(0, totalAmount - paidAmount);
            const isBusy = busyOrderId === order.id;

            return (
              <div
                key={order.id}
                className="bg-white border border-slate-200/80 rounded-3xl p-5 sm:p-6 shadow-2xs space-y-4"
              >
                {/* Top Stage Stepper */}
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100 text-xs font-semibold">
                  <div className="flex items-center gap-2 text-emerald-700">
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    <span>In Process</span>
                  </div>

                  <div className="flex-1 h-px bg-slate-200 mx-2 hidden sm:block" />

                  <div
                    className={`flex items-center gap-2 ${
                      isReady || isDelivered
                        ? 'text-emerald-700 font-bold'
                        : 'text-slate-400'
                    }`}
                  >
                    <PackageCheck className="w-4 h-4 shrink-0" />
                    <span>
                      Ready{order.rackLocation ? ` · ${order.rackLocation}` : ''}
                    </span>
                  </div>

                  <div className="flex-1 h-px bg-slate-200 mx-2 hidden sm:block" />

                  <div
                    className={`flex items-center gap-2 ${
                      isDelivered
                        ? 'text-emerald-700 font-bold'
                        : isCancelled
                        ? 'text-rose-600'
                        : 'text-slate-400'
                    }`}
                  >
                    {isCancelled ? (
                      <XCircle className="w-4 h-4 shrink-0" />
                    ) : (
                      <Truck className="w-4 h-4 shrink-0" />
                    )}
                    <span>{isCancelled ? 'Cancelled' : 'Delivered'}</span>
                  </div>
                </div>

                {/* Middle & Bottom Row */}
                <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
                  {/* Order Info + Garment Chips */}
                  <div className="space-y-3 min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-extrabold text-slate-900 tabular-nums">
                        {order.orderNumber}
                      </span>

                      {order.expressDelivery && (
                        <span className="px-2 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-amber-700 text-[10px] font-bold">
                          Express
                        </span>
                      )}

                      {order.publicToken && (
                        <button
                          type="button"
                          onClick={() => {
                            const url = `/track/${order.publicToken}`;
                            if (onNavigate) onNavigate(url);
                            else window.open(url, '_blank');
                          }}
                          className="px-2.5 py-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-[11px] font-semibold text-slate-700 inline-flex items-center gap-1"
                        >
                          <span>Customer Slip &amp; QR</span>
                          <Printer className="w-3 h-3 text-slate-400" />
                        </button>
                      )}

                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleResendWhatsApp(order)}
                        className="px-2.5 py-1 rounded-lg border border-emerald-200 bg-emerald-50/70 hover:bg-emerald-100/80 text-[11px] font-semibold text-emerald-700 inline-flex items-center gap-1 disabled:opacity-50"
                      >
                        <MessageCircle className="w-3 h-3" />
                        <span>Resend WhatsApp</span>
                      </button>
                    </div>

                    <div className="flex flex-wrap items-center gap-4 text-xs text-slate-600">
                      <span className="font-bold text-slate-800">
                        {order.customer?.name || 'Customer'}
                      </span>
                      {order.customer?.phone && (
                        <span className="inline-flex items-center gap-1 tabular-nums">
                          <Phone className="w-3.5 h-3.5 text-slate-400" />
                          {order.customer.phone}
                        </span>
                      )}
                      <span className="inline-flex items-center gap-1 tabular-nums">
                        <Calendar className="w-3.5 h-3.5 text-slate-400" />
                        Due: {formatShortDate(order.expectedDeliveryAt)}
                      </span>
                    </div>

                    {/* Garment Chips */}
                    <div className="flex flex-wrap items-center gap-2 pt-0.5">
                      {(order.items || []).map((item) => {
                        const chip = parseItemChip(item);
                        return (
                          <div
                            key={chip.id}
                            className="px-2.5 py-1.5 rounded-xl border border-slate-200/90 bg-[#F8FAFC] inline-flex items-center gap-2 text-xs tabular-nums"
                          >
                            <GarmentIcon
                              garmentName={chip.garmentName}
                              categoryName={chip.categoryName}
                              size="sm"
                            />
                            <span className="font-semibold text-slate-800">
                              {chip.qty} × {chip.garmentName}
                              {chip.serviceName ? ` (${chip.serviceName})` : ''}
                            </span>
                            <span className="text-slate-500 font-medium">
                              (₹{chip.unitPrice} = ₹{chip.lineTotal})
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Right Financials & Rack / Delivery Actions */}
                  <div className="flex flex-col sm:flex-row lg:flex-col items-start sm:items-center lg:items-end justify-between gap-3 shrink-0 tabular-nums">
                    <div className="text-left sm:text-right space-y-0.5">
                      <p className="text-lg font-extrabold text-slate-900">₹{totalAmount}</p>
                      <p className="text-[11px] text-slate-500">
                        Paid ₹{paidAmount} ·{' '}
                        <span
                          className={
                            balanceDue > 0
                              ? 'text-rose-600 font-bold'
                              : 'text-emerald-600 font-bold'
                          }
                        >
                          Balance ₹{balanceDue}
                        </span>
                      </p>
                    </div>

                    {!isDelivered && !isCancelled && (
                      <div className="flex items-center gap-2 flex-wrap">
                        <select
                          aria-label={`Rack for ${order.orderNumber}`}
                          disabled={isBusy}
                          value={order.rackLocation || ''}
                          onChange={(e) => handleAssignRack(order, e.target.value)}
                          className="px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500/25 focus:border-indigo-500"
                        >
                          <option value="">Rack</option>
                          {RACK_OPTIONS.map((rack) => (
                            <option key={rack} value={rack}>
                              Rack {rack}
                            </option>
                          ))}
                        </select>

                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => openDeliverModal(order)}
                          className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-2xs transition disabled:opacity-50"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>
                            {balanceDue > 0
                              ? `Collect ₹${balanceDue} & Deliver`
                              : 'Mark Delivered'}
                          </span>
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Collect Payment & Deliver Modal */}
      {checkoutOrder && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-2xs flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-3xl max-w-md w-full p-6 shadow-2xl space-y-5">
            <div className="flex items-start justify-between">
              <div>
                <h3 className="text-base font-extrabold text-slate-900">
                  Complete Pickup · {checkoutOrder.orderNumber}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  {checkoutOrder.customer?.name} · Rack{' '}
                  {checkoutOrder.rackLocation || 'Unassigned'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCheckoutOrder(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleConfirmDeliver} className="space-y-4">
              <div className="rounded-2xl border border-slate-200/80 bg-[#F8FAFC] p-4 flex items-center justify-between text-xs tabular-nums">
                <span className="font-semibold text-slate-600">Balance Due</span>
                <span className="text-base font-extrabold text-slate-900">
                  ₹
                  {Math.max(
                    0,
                    Number(checkoutOrder.totalAmount || 0) -
                      Number(checkoutOrder.paidAmount || 0),
                  )}
                </span>
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-slate-800">
                  Amount Collected Now (₹)
                </label>
                <div className="relative">
                  <IndianRupee className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="number"
                    min={0}
                    max={Math.max(
                      0,
                      Number(checkoutOrder.totalAmount || 0) -
                        Number(checkoutOrder.paidAmount || 0),
                    )}
                    value={collectAmount}
                    onChange={(e) => setCollectAmount(e.target.value)}
                    className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 bg-white text-xs sm:text-sm font-bold text-slate-900 tabular-nums"
                  />
                </div>
              </div>

              <div className="flex items-center gap-2">
                {(['CASH', 'UPI'] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setCollectMode(m)}
                    className={`flex-1 py-2 rounded-xl border text-xs font-bold transition ${
                      collectMode === m
                        ? 'bg-[#4F46E5] text-white border-[#4F46E5]'
                        : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    {m}
                  </button>
                ))}
              </div>

              {collectMode === 'UPI' && (Number(collectAmount) || 0) > 0 && (
                <UpiQrCode
                  upiId={tenant?.upiId}
                  payeeName={tenant?.name || 'VastraDesk Store'}
                  amount={Number(collectAmount) || 0}
                  orderNumber={checkoutOrder.orderNumber}
                  compact
                />
              )}

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setCheckoutOrder(null)}
                  className="px-4 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={completingPickup}
                  className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-60"
                >
                  {completingPickup && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>Confirm &amp; Deliver</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};