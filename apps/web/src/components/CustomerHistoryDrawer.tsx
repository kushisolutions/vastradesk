import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  X,
  Phone,
  Copy,
  Check,
  ExternalLink,
  ChevronDown,
  ChevronUp,
  Loader2,
} from 'lucide-react';
import { apiFetch } from '../lib/apiClient';
import type { CustomerLookupStats } from './CustomerRecognitionStrip';

interface CustomerHistoryDrawerProps {
  open: boolean;
  customerId: string | null;
  fallbackName: string;
  fallbackPhone: string;
  stats: CustomerLookupStats | null;
  onClose: () => void;
  onOpenOrderInRack?: (orderNumber: string) => void;
}

type FilterTab = 'ALL' | 'ACTIVE' | 'DUE' | 'DELIVERED';

export const CustomerHistoryDrawer: React.FC<CustomerHistoryDrawerProps> = ({
  open,
  customerId,
  fallbackName,
  fallbackPhone,
  stats,
  onClose,
  onOpenOrderInRack,
}) => {
  const [tab, setTab] = useState<FilterTab>('ALL');
  const [loading, setLoading] = useState(false);
  const [orders, setOrders] = useState<any[]>([]);
  const [customer, setCustomer] = useState<{
    name: string;
    phone: string;
    notes?: string | null;
  } | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!open || !customerId) return;
    let cancelled = false;
    setLoading(true);
    apiFetch(
      `/api/v1/orders/customers/${encodeURIComponent(customerId)}/orders?status=${tab}&limit=25`,
    )
      .then((res) => {
        if (cancelled) return;
        setCustomer(res?.customer || null);
        setOrders(Array.isArray(res?.items) ? res.items : []);
      })
      .catch(() => {
        if (!cancelled) setOrders([]);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open, customerId, tab]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const displayName = customer?.name || fallbackName || 'Customer';
  const displayPhone = customer?.phone || fallbackPhone || '';

  const copyPhone = async () => {
    try {
      await navigator.clipboard.writeText(displayPhone);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // ignore
    }
  };

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`${displayName} order history`}
      className="fixed inset-0 z-50 flex justify-end bg-slate-950/40 backdrop-blur-[1px]"
      onClick={onClose}
    >
      <aside
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-[460px] h-full bg-white shadow-2xl border-l border-slate-200 flex flex-col"
      >
        <div className="px-5 py-4 border-b border-slate-100 flex items-start justify-between gap-3">
          <div>
            <h3 className="text-base font-extrabold text-slate-900">{displayName}</h3>
            <div className="flex items-center gap-2 mt-1 text-xs tabular-nums">
              <span className="font-semibold text-slate-600">{displayPhone}</span>
              {displayPhone && (
                <>
                  <a
                    href={`tel:${displayPhone}`}
                    className="px-2 py-0.5 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 inline-flex items-center gap-1 font-bold"
                  >
                    <Phone className="w-3 h-3" />
                    Call
                  </a>
                  <button
                    type="button"
                    onClick={copyPhone}
                    className="px-2 py-0.5 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 inline-flex items-center gap-1 font-bold"
                  >
                    {copied ? (
                      <Check className="w-3 h-3 text-emerald-600" />
                    ) : (
                      <Copy className="w-3 h-3" />
                    )}
                    {copied ? 'Copied' : 'Copy'}
                  </button>
                </>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close customer history"
            className="p-1.5 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {stats && (
          <div className="grid grid-cols-3 gap-2 px-5 py-3 bg-[#F8FAFC] border-b border-slate-100 text-center tabular-nums">
            <div className="rounded-xl bg-white border border-slate-200/80 py-2">
              <p className="text-[10px] font-bold text-slate-400 uppercase">Orders</p>
              <p className="text-sm font-extrabold text-slate-900">{stats.totalOrders}</p>
            </div>
            <div className="rounded-xl bg-white border border-slate-200/80 py-2">
              <p className="text-[10px] font-bold text-slate-400 uppercase">Spent</p>
              <p className="text-sm font-extrabold text-slate-900">
                ₹{stats.lifetimeSpend.toLocaleString('en-IN')}
              </p>
            </div>
            <div className="rounded-xl bg-white border border-slate-200/80 py-2">
              <p className="text-[10px] font-bold text-slate-400 uppercase">Pending Due</p>
              <p
                className={`text-sm font-extrabold ${
                  stats.pendingBalance > 0 ? 'text-amber-700' : 'text-emerald-700'
                }`}
              >
                ₹{stats.pendingBalance.toLocaleString('en-IN')}
              </p>
            </div>
          </div>
        )}

        <div className="px-5 py-2.5 border-b border-slate-100 flex items-center gap-1.5 overflow-x-auto">
          {(
            [
              { id: 'ALL', label: 'All' },
              { id: 'ACTIVE', label: 'Active / In Rack' },
              { id: 'DUE', label: 'Due' },
              { id: 'DELIVERED', label: 'Delivered' },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`px-3 py-1 rounded-full text-xs font-bold border whitespace-nowrap transition ${
                tab === t.id
                  ? 'bg-[#4F46E5] text-white border-[#4F46E5]'
                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-3">
          {loading ? (
            <div className="py-12 flex items-center justify-center text-xs text-slate-500 gap-2">
              <Loader2 className="w-4 h-4 animate-spin text-[#4F46E5]" />
              <span>Loading order history...</span>
            </div>
          ) : orders.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-200 p-8 text-center text-xs text-slate-400">
              No orders found for this filter.
            </div>
          ) : (
            orders.map((ord) => {
              const total = Number(ord.totalAmount || 0);
              const paid = Number(ord.paidAmount || 0);
              const due = Math.max(0, total - paid);
              const isExpanded = expandedId === ord.id;
              const items = Array.isArray(ord.items) ? ord.items : [];
              const totalPcs = items.reduce(
                (s: number, it: any) => s + Number(it.quantity || 1),
                0,
              );

              return (
                <div
                  key={ord.id}
                  className="rounded-2xl border border-slate-200/90 bg-white p-3.5 space-y-2.5 tabular-nums"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-xs font-extrabold text-slate-900">#{ord.orderNumber}</p>
                      <p className="text-[11px] text-slate-500">
                        {new Date(ord.createdAt).toLocaleDateString('en-IN', {
                          day: '2-digit',
                          month: 'short',
                          year: 'numeric',
                        })}{' '}
                        • {totalPcs} pcs
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      {ord.rackLocation && (
                        <span className="px-2 py-0.5 rounded-full bg-indigo-50 text-[#4338CA] text-[10px] font-extrabold">
                          {ord.rackLocation}
                        </span>
                      )}
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                          due > 0
                            ? 'bg-amber-100 text-amber-800'
                            : 'bg-emerald-50 text-emerald-700'
                        }`}
                      >
                        {ord.status}
                      </span>
                    </div>
                  </div>

                  <p className="text-xs text-slate-700 line-clamp-2">
                    {items
                      .map(
                        (it: any) =>
                          `${it.service?.itemName || 'Garment'} (${it.service?.serviceType || 'Service'}) ×${it.quantity}`,
                      )
                      .join(', ')}
                  </p>

                  <div className="flex items-center justify-between text-[11px] font-bold pt-1 border-t border-slate-100">
                    <span className="text-slate-700">
                      Total ₹{Math.round(total).toLocaleString('en-IN')} • Paid ₹
                      {Math.round(paid).toLocaleString('en-IN')}
                    </span>
                    <span className={due > 0 ? 'text-amber-700' : 'text-emerald-700'}>
                      {due > 0 ? `Due ₹${Math.round(due).toLocaleString('en-IN')}` : 'PAID'}
                    </span>
                  </div>

                  {isExpanded && (
                    <div className="rounded-xl bg-[#F8FAFC] border border-slate-200/70 p-2.5 space-y-1.5 text-[11px]">
                      {items.map((it: any) => (
                        <div key={it.id} className="flex justify-between gap-2">
                          <span className="text-slate-700">
                            <strong className="text-slate-900">{it.tagCode}</strong> ·{' '}
                            {it.service?.itemName} ({it.service?.serviceType}) ×{it.quantity}
                            {it.itemNotes ? ` — ${it.itemNotes}` : ''}
                          </span>
                          <span className="font-bold text-slate-900">
                            ₹
                            {Math.round(
                              Number(it.unitPrice || 0) * Number(it.quantity || 1),
                            )}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}

                  <div className="flex items-center justify-between gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setExpandedId(isExpanded ? null : ord.id)}
                      className="text-[11px] font-bold text-slate-600 hover:text-slate-900 inline-flex items-center gap-1"
                    >
                      {isExpanded ? (
                        <ChevronUp className="w-3.5 h-3.5" />
                      ) : (
                        <ChevronDown className="w-3.5 h-3.5" />
                      )}
                      {isExpanded ? 'Hide Items' : 'Items'}
                    </button>

                    {onOpenOrderInRack && (
                      <button
                        type="button"
                        onClick={() => onOpenOrderInRack(ord.orderNumber)}
                        className="px-2.5 py-1.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-[11px] font-bold text-slate-700 inline-flex items-center gap-1"
                      >
                        <ExternalLink className="w-3 h-3" />
                        Open Order
                      </button>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </aside>
    </div>,
    document.body,
  );
};