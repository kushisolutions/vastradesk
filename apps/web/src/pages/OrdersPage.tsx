import React, { useState } from 'react';
import {
  Search,
  PackageCheck,
  ExternalLink,
  XCircle,
  CheckCircle2,
  Phone,
  Clock,
} from 'lucide-react';
import { Order, OrderStatus, UserRole } from '../types';
import { GarmentIcon } from '../components/VisualIcons';
import { MessageCircle } from 'lucide-react';
import { apiFetch } from '../lib/apiClient';

interface OrdersPageProps {
  orders: Order[];
  userRole: UserRole;
  onMarkReady: (id: string, rack: string) => Promise<void>;
  onCollectAndDeliver: (id: string, mode: 'CASH' | 'UPI', amountPaidNow: number) => Promise<void>;
  onCancelOrder: (id: string) => Promise<void>;
  onOpenTrack: (token: string) => void;
}

const STATUS_TABS: { id: 'ALL' | OrderStatus; label: string }[] = [
  { id: 'ALL', label: 'All Orders' },
  { id: 'RECEIVED', label: '1. Washing / In Shop' },
  { id: 'READY', label: '2. Ready on Rack' },
  { id: 'DELIVERED', label: '3. Delivered' },
  { id: 'CANCELLED', label: 'Cancelled' },
];

const QUICK_RACKS = ['A-1', 'A-2', 'B-1', 'Shelf'];

export const OrdersPage: React.FC<OrdersPageProps> = ({
  orders,
  userRole,
  onMarkReady,
  onCollectAndDeliver,
  onCancelOrder,
  onOpenTrack,
}) => {
  const [statusFilter, setStatusFilter] = useState<'ALL' | OrderStatus>('ALL');
  const [search, setSearch] = useState('');
  const [racks, setRacks] = useState<Record<string, string>>({});
  const [payModes, setPayModes] = useState<Record<string, 'CASH' | 'UPI'>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [resendingOrderId, setResendingOrderId] = useState<string | null>(null);


  const filtered = orders.filter((o) => {
    const matchesStatus =
      statusFilter === 'ALL'
        ? true
        : statusFilter === 'RECEIVED'
          ? o.status === 'RECEIVED' || o.status === 'IN_PROCESS'
          : o.status === statusFilter;
    const q = search.trim().toLowerCase();
    const matchesQuery =
      !q ||
      o.orderNumber.toLowerCase().includes(q) ||
      o.customerPhone.includes(q) ||
      o.customerName.toLowerCase().includes(q) ||
      (o.rackLocation || '').toLowerCase().includes(q);
    return matchesStatus && matchesQuery;
  });


const handleResendWhatsapp = async (orderId: string, orderNumber: string) => {
  setResendingOrderId(orderId);
  try {
    await apiFetch(`/api/v1/orders/${orderId}/resend-whatsapp`, { method: 'POST' });
    alert(`WhatsApp update sent for ${orderNumber}`);
  } catch (err: any) {
    alert(err?.message || 'Could not send WhatsApp update.');
  } finally {
    setResendingOrderId(null);
  }
};

  return (
    <div className="space-y-4 sm:space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-slate-100">
            Orders & Rack Tracking
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
            Customer forgot slip? Type the last 4 digits of their phone number below.
          </p>
        </div>

        <div className="relative w-full sm:w-80">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
          <input
            type="text"
            placeholder="Search last 4 digits, name, or rack..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-10 pr-4 py-2.5 text-base sm:text-sm bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 text-slate-900 dark:text-slate-100 rounded-xl focus:outline-none focus:border-indigo-500"
          />
        </div>
      </div>

      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5">
        {STATUS_TABS.map((tab) => {
          const count =
            tab.id === 'ALL'
              ? orders.length
              : tab.id === 'RECEIVED'
                ? orders.filter((o) => o.status === 'RECEIVED' || o.status === 'IN_PROCESS').length
                : orders.filter((o) => o.status === tab.id).length;
          return (
            <button
              key={tab.id}
              onClick={() => setStatusFilter(tab.id)}
              className={`px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 transition-all ${
                statusFilter === tab.id
                  ? 'bg-slate-900 dark:bg-indigo-600 text-white shadow-sm'
                  : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border border-slate-200/90 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
            >
              {tab.label} ({count})
            </button>
          );
        })}
      </div>

      {filtered.length === 0 ? (
        <div className="smooth-card p-10 text-center text-sm text-slate-400">
          No orders found in this tab.
        </div>
      ) : (
        <div className="space-y-3.5">
          {filtered.map((order) => {
            const due = Math.max(0, order.totalAmount - order.paidAmount);
            const rackVal = racks[order.id] ?? order.rackLocation ?? '';
            const modeVal = payModes[order.id] ?? 'UPI';
            const isBusy = busyId === order.id;

            const stepNum =
              order.status === 'DELIVERED'
                ? 3
                : order.status === 'READY'
                  ? 2
                  : order.status === 'CANCELLED'
                    ? 0
                    : 1;

            return (
              <div key={order.id} className="smooth-card p-4 sm:p-5 space-y-4">
                {order.status !== 'CANCELLED' && (
                  <div className="grid grid-cols-3 gap-2 text-[11px] font-semibold">
                    <div
                      className={`py-1.5 px-2.5 rounded-lg text-center ${
                        stepNum >= 1
                          ? 'bg-indigo-50 dark:bg-indigo-950/70 text-indigo-700 dark:text-indigo-300 border border-indigo-200/70 dark:border-indigo-800/60'
                          : 'bg-slate-50 dark:bg-slate-800/60 text-slate-400'
                      }`}
                    >
                      1. Received
                    </div>
                    <div
                      className={`py-1.5 px-2.5 rounded-lg text-center ${
                        stepNum >= 2
                          ? 'bg-amber-50 dark:bg-amber-950/70 text-amber-800 dark:text-amber-300 border border-amber-200/80 dark:border-amber-800/60'
                          : 'bg-slate-50 dark:bg-slate-800/60 text-slate-400'
                      }`}
                    >
                      2. Ready on Rack
                    </div>
                    <div
                      className={`py-1.5 px-2.5 rounded-lg text-center ${
                        stepNum >= 3
                          ? 'bg-emerald-50 dark:bg-emerald-950/70 text-emerald-700 dark:text-emerald-300 border border-emerald-200/80 dark:border-emerald-800/60'
                          : 'bg-slate-50 dark:bg-slate-800/60 text-slate-400'
                      }`}
                    >
                      3. Delivered
                    </div>
                  </div>
                )}

                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                  <div className="space-y-2 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-bold text-slate-900 dark:text-slate-100 text-base">
                        {order.orderNumber}
                      </span>
                      {order.rackLocation && (
                        <span className="px-2.5 py-0.5 rounded-md bg-slate-900 dark:bg-slate-700 text-white text-xs font-bold">
                          Rack: {order.rackLocation}
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={() => onOpenTrack(order.publicToken)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-indigo-50 dark:hover:bg-indigo-950 text-slate-700 dark:text-slate-200 hover:text-indigo-700 dark:hover:text-indigo-300 text-xs font-semibold"
                      >
                        Customer Slip & QR <ExternalLink className="w-3 h-3" />
                      </button>
                      <button
  type="button"
  disabled={resendingOrderId === order.id}
  onClick={() => handleResendWhatsapp(order.id, order.orderNumber)}
  className="px-3 py-1.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/70 border border-emerald-200 dark:border-emerald-800/60 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-50"
>
  <MessageCircle className="w-3.5 h-3.5" />
  {resendingOrderId === order.id ? 'Sending...' : 'Resend WhatsApp'}
</button>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs sm:text-sm text-slate-800 dark:text-slate-200 font-semibold">
                      <span>{order.customerName}</span>
                      <a
                        href={`tel:${order.customerPhone}`}
                        className="inline-flex items-center gap-1 text-indigo-600 dark:text-indigo-400 hover:underline"
                      >
                        <Phone className="w-3.5 h-3.5" />
                        {order.customerPhone}
                      </a>
                      <span className="inline-flex items-center gap-1 text-xs font-normal text-slate-500 dark:text-slate-400">
                        <Clock className="w-3 h-3" /> Delivery: {order.expectedDeliveryAt}
                      </span>
                    </div>

                    <div className="flex flex-wrap gap-2 pt-0.5">
                      {order.items.map((item) => (
                        <div
                          key={item.id}
                          className="inline-flex items-center gap-2 px-2.5 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700 text-xs"
                        >
                          <GarmentIcon itemName={item.itemName} size="sm" />
                          <div>
                            <p className="font-bold text-slate-900 dark:text-slate-100">
                              {item.quantity}× {item.itemName}
                            </p>
                            <p className="text-[10px] text-slate-500 dark:text-slate-400">
                              {item.serviceType}
                            </p>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="flex flex-col sm:flex-row lg:flex-col sm:items-center lg:items-end justify-between gap-3 pt-3 lg:pt-0 border-t lg:border-t-0 border-slate-100 dark:border-slate-800">
                    <div className="flex sm:flex-col items-baseline sm:items-end justify-between w-full sm:w-auto">
                      <p className="text-lg font-bold text-slate-900 dark:text-slate-100">
                        ₹{order.totalAmount}
                      </p>
                      <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                        Paid ₹{order.paidAmount} ·{' '}
                        <span
                          className={
                            due > 0
                              ? 'text-amber-700 dark:text-amber-400 font-bold'
                              : 'text-emerald-600 dark:text-emerald-400 font-bold'
                          }
                        >
                          {due > 0 ? `Balance ₹${due}` : 'Full Paid'}
                        </span>
                      </p>
                    </div>

                    {(order.status === 'RECEIVED' || order.status === 'IN_PROCESS') && (
                      <div className="space-y-2 w-full sm:w-auto">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                            Rack:
                          </span>
                          {QUICK_RACKS.map((r) => (
                            <button
                              key={r}
                              type="button"
                              onClick={() => setRacks((p) => ({ ...p, [order.id]: r }))}
                              className={`px-2 py-1 rounded-lg text-[11px] font-bold border ${
                                rackVal === r
                                  ? 'bg-slate-900 dark:bg-indigo-600 text-white border-slate-900 dark:border-indigo-600'
                                  : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                              }`}
                            >
                              {r}
                            </button>
                          ))}
                          <input
                            type="text"
                            placeholder="Custom"
                            value={rackVal}
                            onChange={(e) => setRacks((p) => ({ ...p, [order.id]: e.target.value }))}
                            className="w-20 px-2.5 py-1 text-xs font-bold bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-lg uppercase"
                          />
                        </div>

                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={async () => {
                              setBusyId(order.id);
                              try {
                                await onMarkReady(order.id, rackVal.trim() || 'COUNTER');
                              } finally {
                                setBusyId(null);
                              }
                            }}
                            className="flex-1 min-h-[42px] px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold flex items-center justify-center gap-1.5 shadow-sm"
                          >
                            <PackageCheck className="w-4 h-4" /> Mark Ready & Send WhatsApp
                          </button>
                          {userRole === 'OWNER' && (
                            <button
                              type="button"
                              onClick={() => onCancelOrder(order.id)}
                              className="min-h-[42px] min-w-[42px] rounded-xl border border-rose-200 dark:border-rose-800/70 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950 flex items-center justify-center"
                              title="Cancel Order"
                            >
                              <XCircle className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </div>
                    )}

                    {order.status === 'READY' && (
                      <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
                        {due > 0 && (
                          <div className="flex rounded-xl border border-slate-200 dark:border-slate-700 overflow-hidden bg-slate-50 dark:bg-slate-800">
                            {(['UPI', 'CASH'] as const).map((m) => (
                              <button
                                key={m}
                                type="button"
                                onClick={() => setPayModes((p) => ({ ...p, [order.id]: m }))}
                                className={`px-3 py-2 text-xs font-bold ${
                                  modeVal === m
                                    ? 'bg-slate-900 dark:bg-indigo-600 text-white'
                                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700'
                                }`}
                              >
                                {m}
                              </button>
                            ))}
                          </div>
                        )}
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={async () => {
                            setBusyId(order.id);
                            try {
                              await onCollectAndDeliver(order.id, modeVal, due);
                            } finally {
                              setBusyId(null);
                            }
                          }}
                          className="flex-1 sm:flex-initial min-h-[42px] px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center justify-center gap-1.5 shadow-sm"
                        >
                          <CheckCircle2 className="w-4 h-4" />
                          {due > 0 ? `Collect ₹${due} & Hand Over` : 'Hand Over Clothes'}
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
    </div>
  );
};
