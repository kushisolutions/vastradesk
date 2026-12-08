import React, { useEffect, useState } from 'react';
import {
  Search,
  ExternalLink,
  MessageCircle,
  PackageCheck,
  Truck,
  XCircle,
  Loader2,
  Phone,
  Clock,
  QrCode,
  X,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
} from 'lucide-react';
import { apiFetch } from '../lib/apiClient';
import { OrderStepper } from '../components/OrderStepper';
import { UpiQrCode } from '../components/UpiQrCode';

interface OrdersPageProps {
  tenant?: any;
  highlightOrderId?: string | null;
}

function extractOrderList(payload: any): any[] {
  if (Array.isArray(payload)) return payload;
  if (Array.isArray(payload?.orders)) return payload.orders;
  if (Array.isArray(payload?.data)) return payload.data;
  if (Array.isArray(payload?.items)) return payload.items;
  return [];
}

export const OrdersPage: React.FC<OrdersPageProps> = ({ tenant, highlightOrderId }) => {
  const [allOrders, setAllOrders] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [search, setSearch] = useState('');

  // Rack selection per order
  const [selectedRacks, setSelectedRacks] = useState<Record<string, string>>({});
  const [busyOrderId, setBusyOrderId] = useState<string | null>(null);
  const [resendingOrderId, setResendingOrderId] = useState<string | null>(null);

  // Delivery & Balance Settlement Modal (with UPI QR)
  const [settleOrder, setSettleOrder] = useState<any | null>(null);
  const [settleMode, setSettleMode] = useState<'UPI' | 'CASH'>('UPI');
  const [settling, setSettling] = useState(false);

  const fetchOrders = async (silent = false) => {
    if (!silent) setLoading(true);
    setLoadError(null);
    try {
      const params = new URLSearchParams();
      if (search.trim()) params.set('q', search.trim());
      const qs = params.toString();
      const data = await apiFetch(`/api/v1/orders${qs ? `?${qs}` : ''}`);
      setAllOrders(extractOrderList(data));
    } catch (err: any) {
      setLoadError(err?.message || 'Could not load orders from server.');
      setAllOrders([]);
    } finally {
      if (!silent) setLoading(false);
    }
  };

  useEffect(() => {
    fetchOrders();
  }, [search]);

  const handleMarkReady = async (order: any) => {
    const rack = (selectedRacks[order.id] || 'A-1').trim();
    setBusyOrderId(order.id);
    try {
      await apiFetch(`/api/v1/orders/${order.id}/ready`, {
        method: 'PATCH',
        body: JSON.stringify({ rackLocation: rack }),
      });
      await fetchOrders(true);
    } catch (err: any) {
      alert(err?.message || 'Could not update rack status.');
    } finally {
      setBusyOrderId(null);
    }
  };

  const handleCustomRack = (orderId: string) => {
    const custom = window.prompt('Enter custom rack or shelf code (e.g., C-4, Hanging-2):');
    if (custom && custom.trim()) {
      setSelectedRacks((prev) => ({ ...prev, [orderId]: custom.trim() }));
    }
  };

  const handleConfirmDeliver = async () => {
    if (!settleOrder) return;
    const due = Math.max(0, Number(settleOrder.totalAmount) - Number(settleOrder.paidAmount));
    setSettling(true);
    try {
      await apiFetch(`/api/v1/orders/${settleOrder.id}/deliver`, {
        method: 'PATCH',
        body: JSON.stringify({
          paymentMode: settleMode,
          amountPaidNow: due,
          deliverNow: true,
        }),
      });
      setSettleOrder(null);
      await fetchOrders(true);
    } catch (err: any) {
      alert(err?.message || 'Could not complete delivery.');
    } finally {
      setSettling(false);
    }
  };

  const handleResendWhatsapp = async (order: any) => {
    setResendingOrderId(order.id);
    try {
      await apiFetch(`/api/v1/orders/${order.id}/resend-whatsapp`, { method: 'POST' });
      alert(`WhatsApp notification queued for ${order.orderNumber}.`);
    } catch (err: any) {
      alert(err?.message || 'Could not send WhatsApp update.');
    } finally {
      setResendingOrderId(null);
    }
  };

  const handleCancelOrder = async (order: any) => {
    if (!window.confirm(`Cancel order ${order.orderNumber}?`)) return;
    setBusyOrderId(order.id);
    try {
      await apiFetch(`/api/v1/orders/${order.id}/cancel`, { method: 'PATCH' });
      await fetchOrders(true);
    } catch (err: any) {
      alert(err?.message || 'Could not cancel order.');
    } finally {
      setBusyOrderId(null);
    }
  };

  const counts = {
    ALL: allOrders.filter((o) => o.status !== 'CANCELLED').length,
    IN_SHOP: allOrders.filter((o) => o.status === 'RECEIVED' || o.status === 'IN_PROCESS').length,
    READY: allOrders.filter((o) => o.status === 'READY').length,
    DELIVERED: allOrders.filter((o) => o.status === 'DELIVERED').length,
    CANCELLED: allOrders.filter((o) => o.status === 'CANCELLED').length,
  };

  const visibleOrders = allOrders.filter((o) => {
    if (statusFilter === 'ALL') return o.status !== 'CANCELLED';
    if (statusFilter === 'IN_SHOP') return o.status === 'RECEIVED' || o.status === 'IN_PROCESS';
    return o.status === statusFilter;
  });

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-5">
      {/* Header & Search */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
            Orders &amp; Rack Tracking
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            Track garment progress, assign rack locations, and collect pickup payments.
          </p>
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto">
          <div className="relative flex-1 sm:w-80">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search order #, phone, name, or rack..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full pl-10 pr-4 py-2.5 rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm shadow-sm"
            />
          </div>

          <button
            type="button"
            onClick={() => fetchOrders()}
            disabled={loading}
            className="p-2.5 rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-50 shadow-sm"
            title="Refresh orders"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin text-indigo-600' : ''}`} />
          </button>
        </div>
      </div>

      {/* Filter Pills */}
      <div className="flex flex-wrap gap-2">
        {[
          { id: 'ALL', label: `All Active (${counts.ALL})` },
          { id: 'IN_SHOP', label: `In Process (${counts.IN_SHOP})` },
          { id: 'READY', label: `Ready on Rack (${counts.READY})` },
          { id: 'DELIVERED', label: `Delivered (${counts.DELIVERED})` },
          { id: 'CANCELLED', label: `Cancelled (${counts.CANCELLED})` },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setStatusFilter(tab.id)}
            className={`px-4 py-2 rounded-full text-xs font-semibold border transition ${
              statusFilter === tab.id
                ? 'bg-slate-900 dark:bg-indigo-600 text-white border-slate-900 dark:border-indigo-600 shadow-sm'
                : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:bg-slate-50'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Error Banner */}
      {loadError && (
        <div className="p-4 rounded-2xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs font-semibold flex items-center justify-between gap-3">
          <span className="inline-flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            {loadError}
          </span>
          <button
            type="button"
            onClick={() => fetchOrders()}
            className="px-3 py-1 rounded-lg bg-rose-600 text-white text-xs font-bold"
          >
            Retry
          </button>
        </div>
      )}

      {/* Orders List with Loading Skeletons */}
      {loading ? (
        <div className="space-y-4">
          {[1, 2, 3].map((n) => (
            <div
              key={n}
              className="h-44 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-5 animate-pulse space-y-4"
            >
              <div className="h-4 w-1/3 bg-slate-200 dark:bg-slate-800 rounded-lg" />
              <div className="h-6 w-2/3 bg-slate-100 dark:bg-slate-800/70 rounded-lg" />
              <div className="h-10 w-full bg-slate-100 dark:bg-slate-800/50 rounded-xl" />
            </div>
          ))}
        </div>
      ) : visibleOrders.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-3xl p-12 text-center">
          <p className="text-base font-bold text-slate-800 dark:text-white">
            No matching orders found
          </p>
          <p className="text-xs text-slate-500 mt-1">
            Create a new bill in Counter Billing or switch filter tabs above.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {visibleOrders.map((order) => {
            const total = Number(order.totalAmount || 0);
            const paid = Number(order.paidAmount || 0);
            const due = Math.max(0, total - paid);
            const currentRack = selectedRacks[order.id] || order.rackLocation || 'A-1';
            const isHighlighted = highlightOrderId && order.id === highlightOrderId;

            return (
              <div
                key={order.id}
                className={`bg-white dark:bg-slate-900 border rounded-3xl p-5 shadow-sm transition space-y-4 ${
                  isHighlighted
                    ? 'border-indigo-500 ring-2 ring-indigo-500/20'
                    : 'border-slate-200/80 dark:border-slate-800'
                }`}
              >
                {/* Clean 3-Stage Stepper */}
                <div className="pb-3 border-b border-slate-100 dark:border-slate-800">
                  <OrderStepper status={order.status} rackLocation={order.rackLocation} compact />
                </div>

                {/* Order Meta & Financials */}
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-base font-extrabold text-slate-900 dark:text-white">
                        {order.orderNumber}
                      </span>

                      <a
                        href={`/track/${order.publicToken}`}
                        target="_blank"
                        rel="noreferrer"
                        className="px-3 py-1 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-slate-700 dark:text-slate-200 text-xs font-semibold inline-flex items-center gap-1"
                      >
                        Customer Slip &amp; QR
                        <ExternalLink className="w-3 h-3" />
                      </a>

                      <button
                        type="button"
                        disabled={resendingOrderId === order.id}
                        onClick={() => handleResendWhatsapp(order)}
                        className="px-3 py-1 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 text-xs font-semibold inline-flex items-center gap-1 disabled:opacity-50"
                      >
                        {resendingOrderId === order.id ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <MessageCircle className="w-3.5 h-3.5" />
                        )}
                        {resendingOrderId === order.id ? 'Sending...' : 'Resend WhatsApp'}
                      </button>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600 dark:text-slate-300">
                      <span className="font-bold text-slate-900 dark:text-white">
                        {order.customer?.name}
                      </span>
                      <a
                        href={`tel:${order.customer?.phone}`}
                        className="inline-flex items-center gap-1 text-indigo-600 dark:text-indigo-400 font-semibold"
                      >
                        <Phone className="w-3 h-3" />
                        {order.customer?.phone}
                      </a>
                      <span className="inline-flex items-center gap-1 text-slate-500">
                        <Clock className="w-3 h-3" />
                        Due: {new Date(order.expectedDeliveryAt).toLocaleDateString('en-IN')}
                      </span>
                    </div>

                    {/* Garments with Per-Item Pricing Breakdown */}
                    <div className="flex flex-wrap gap-2 pt-1">
                      {(order.items || []).map((item: any) => {
                        const unit = Number(item.unitPrice || item.service?.basePrice || 0);
                        const sub = unit * item.quantity;
                        const garmentLabel = (
                          item.service?.itemName ||
                          item.service?.name ||
                          'Garment'
                        ).replace(/^\[ARCHIVED\]\s*/, '');
                        return (
                          <div
                            key={item.id}
                            className="px-3 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200/70 dark:border-slate-700 text-xs"
                          >
                            <span className="font-bold text-slate-900 dark:text-white">
                              {item.quantity} × {garmentLabel}
                            </span>
                            <span className="text-slate-500 dark:text-slate-400 ml-1.5">
                              (₹{unit} = <strong>₹{sub}</strong>)
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Right Side: Amount & Intuitive Next Action */}
                  <div className="flex flex-col sm:flex-row lg:flex-col items-start sm:items-center lg:items-end justify-between gap-3 shrink-0">
                    <div className="lg:text-right">
                      <p className="text-xl font-extrabold text-slate-900 dark:text-white">
                        ₹{total}
                      </p>
                      <p className="text-xs font-medium text-slate-500">
                        Paid ₹{paid} ·{' '}
                        {due > 0 ? (
                          <span className="font-bold text-amber-600 dark:text-amber-400">
                            Balance ₹{due}
                          </span>
                        ) : (
                          <span className="font-bold text-emerald-600">Paid in Full</span>
                        )}
                      </p>
                    </div>

                    {(order.status === 'RECEIVED' || order.status === 'IN_PROCESS') && (
                      <div className="flex flex-col sm:items-end gap-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-[11px] font-semibold text-slate-400 mr-1">
                            Assign Rack:
                          </span>
                          {['A-1', 'A-2', 'B-1', 'Shelf'].map((rack) => (
                            <button
                              key={rack}
                              type="button"
                              onClick={() =>
                                setSelectedRacks((prev) => ({ ...prev, [order.id]: rack }))
                              }
                              className={`px-2.5 py-1 rounded-lg text-xs font-bold border transition ${
                                currentRack === rack
                                  ? 'bg-indigo-600 text-white border-indigo-600'
                                  : 'bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                              }`}
                            >
                              {rack}
                            </button>
                          ))}
                          <button
                            type="button"
                            onClick={() => handleCustomRack(order.id)}
                            className={`px-2.5 py-1 rounded-lg text-xs font-bold border ${
                              !['A-1', 'A-2', 'B-1', 'Shelf'].includes(currentRack)
                                ? 'bg-indigo-600 text-white border-indigo-600'
                                : 'bg-slate-50 dark:bg-slate-800 text-slate-500 border-slate-200 dark:border-slate-700'
                            }`}
                          >
                            {!['A-1', 'A-2', 'B-1', 'Shelf'].includes(currentRack)
                              ? currentRack
                              : 'Custom'}
                          </button>
                        </div>

                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            disabled={busyOrderId === order.id}
                            onClick={() => handleMarkReady(order)}
                            className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shadow-sm inline-flex items-center gap-1.5 disabled:opacity-60"
                          >
                            {busyOrderId === order.id ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <PackageCheck className="w-3.5 h-3.5" />
                            )}
                            Mark Ready ({currentRack}) &amp; Notify
                          </button>

                          <button
                            type="button"
                            disabled={busyOrderId === order.id}
                            onClick={() => handleCancelOrder(order)}
                            title="Cancel Order"
                            className="p-2 rounded-xl border border-rose-200 dark:border-rose-900/60 text-rose-500 hover:bg-rose-50"
                          >
                            <XCircle className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    )}

                    {order.status === 'READY' && (
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setSettleOrder(order);
                            setSettleMode('UPI');
                          }}
                          className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-sm inline-flex items-center gap-1.5"
                        >
                          {due > 0 ? (
                            <QrCode className="w-3.5 h-3.5" />
                          ) : (
                            <Truck className="w-3.5 h-3.5" />
                          )}
                          {due > 0 ? `Collect ₹${due} & Deliver` : 'Complete Delivery'}
                        </button>
                      </div>
                    )}

                    {order.status === 'DELIVERED' && (
                      <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 text-xs font-bold">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Delivered
                      </span>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Pickup Settlement & UPI QR Modal */}
      {settleOrder && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl max-w-md w-full p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                  Pickup &amp; Payment Settlement
                </h3>
                <p className="text-xs text-slate-500">
                  {settleOrder.orderNumber} · {settleOrder.customer?.name} (Rack{' '}
                  {settleOrder.rackLocation || 'Main'})
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSettleOrder(null)}
                className="p-2 rounded-xl text-slate-400 hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {Math.max(0, Number(settleOrder.totalAmount) - Number(settleOrder.paidAmount)) > 0 ? (
              <>
                <div className="grid grid-cols-2 gap-2">
                  {(['UPI', 'CASH'] as const).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setSettleMode(m)}
                      className={`py-2.5 rounded-xl text-xs font-bold border transition ${
                        settleMode === m
                          ? 'bg-indigo-600 text-white border-indigo-600'
                          : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      Collect via {m}
                    </button>
                  ))}
                </div>

                {settleMode === 'UPI' && (
                  <UpiQrCode
                    upiId={tenant?.upiId}
                    payeeName={tenant?.name || 'VastraDesk Store'}
                    amount={Math.max(
                      0,
                      Number(settleOrder.totalAmount) - Number(settleOrder.paidAmount),
                    )}
                    orderNumber={settleOrder.orderNumber}
                    compact
                  />
                )}
              </>
            ) : (
              <div className="p-4 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 text-xs font-semibold">
                Full payment of ₹{Number(settleOrder.totalAmount)} has already been received. Ready
                to hand over garments.
              </div>
            )}

            <button
              type="button"
              disabled={settling}
              onClick={handleConfirmDeliver}
              className="w-full py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold inline-flex items-center justify-center gap-2 disabled:opacity-60"
            >
              {settling && <Loader2 className="w-4 h-4 animate-spin" />}
              {settling ? 'Completing Delivery...' : 'Confirm Payment & Mark Delivered'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
};