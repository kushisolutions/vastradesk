import React, { useEffect, useMemo, useState } from 'react';
import {
  IndianRupee,
  ShoppingBag,
  Clock,
  CheckCircle2,
  RefreshCw,
  ArrowUpRight,
  Banknote,
  Smartphone,
} from 'lucide-react';
import { apiFetch } from '../lib/apiClient';
import { OrderStatusFilter } from './OrdersPage';

interface ReportsPageProps {
  tenant?: any;
  onJumpToOrders?: (filter: OrderStatusFilter) => void;
}

function formatInr(val: number): string {
  return `₹${Math.round(Number(val) || 0).toLocaleString('en-IN')}`;
}

export const ReportsPage: React.FC<ReportsPageProps> = ({
  tenant,
  onJumpToOrders,
}) => {
  const [orders, setOrders] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const loadReportData = async (manual = false) => {
    if (manual) setRefreshing(true);
    else setLoading(true);
    try {
      const res = await apiFetch('/api/v1/orders').catch(() => []);
      const list = Array.isArray(res) ? res : res?.orders || res?.data || [];
      setOrders(Array.isArray(list) ? list : []);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    loadReportData(false);
  }, []);

  const metrics = useMemo(() => {
    let grossRevenue = 0;
    let collectedAmount = 0;
    let cashCollected = 0;
    let upiCollected = 0;
    let pendingBalance = 0;
    let inProcessCount = 0;
    let readyCount = 0;
    let deliveredCount = 0;
    let cancelledCount = 0;
    let totalGarments = 0;

    for (const o of orders) {
      const st = String(o.status || '').toUpperCase();
      if (st === 'CANCELLED') {
        cancelledCount++;
        continue;
      }

      const total = Number(o.totalAmount || 0);
      const paid = Number(o.paidAmount || 0);
      const due = Math.max(0, total - paid);
      const mode = String(o.advanceMode || o.paymentMode || '').toUpperCase();

      grossRevenue += total;
      collectedAmount += paid;
      pendingBalance += due;

      if (paid > 0) {
        if (mode === 'UPI') upiCollected += paid;
        else cashCollected += paid;
      }

      if (st === 'DELIVERED') deliveredCount++;
      else if (st === 'READY_FOR_PICKUP' || st === 'READY') readyCount++;
      else inProcessCount++;

      const items = Array.isArray(o.items) ? o.items : [];
      for (const it of items) {
        totalGarments += Number(it.quantity || 1);
      }
    }

    return {
      grossRevenue,
      collectedAmount,
      cashCollected,
      upiCollected,
      pendingBalance,
      inProcessCount,
      readyCount,
      deliveredCount,
      cancelledCount,
      totalGarments,
      activeOrdersCount: inProcessCount + readyCount,
    };
  }, [orders]);

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-7 py-6 space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl sm:text-[28px] font-extrabold text-slate-900 tracking-tight">
            Reports &amp; Insights
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            Store revenue summary, pending dues, and rack turnaround breakdown
          </p>
        </div>

        <button
          type="button"
          onClick={() => loadReportData(true)}
          disabled={refreshing}
          className="px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700 inline-flex items-center gap-1.5 self-start sm:self-auto"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
          <span>Refresh</span>
        </button>
      </div>

      {/* KPI Cards */}
      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className="h-32 rounded-3xl bg-slate-100 animate-pulse" />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 tabular-nums">
          <div className="bg-white border border-slate-200/80 rounded-3xl p-5 shadow-2xs space-y-2">
            <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
              <span>Gross Order Value</span>
              <div className="w-8 h-8 rounded-xl bg-indigo-50 text-[#4F46E5] flex items-center justify-center">
                <IndianRupee className="w-4 h-4" />
              </div>
            </div>
            <p className="text-2xl font-extrabold text-slate-900">
              {formatInr(metrics.grossRevenue)}
            </p>
            <p className="text-[11px] text-slate-400">
              {metrics.totalGarments} total garments billed
            </p>
          </div>

          <div className="bg-white border border-slate-200/80 rounded-3xl p-5 shadow-2xs space-y-2">
            <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
              <span>Collected Payments</span>
              <div className="w-8 h-8 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
                <CheckCircle2 className="w-4 h-4" />
              </div>
            </div>
            <p className="text-2xl font-extrabold text-emerald-700">
              {formatInr(metrics.collectedAmount)}
            </p>
            <div className="flex items-center gap-3 text-[11px] text-slate-500">
              <span className="inline-flex items-center gap-1">
                <Banknote className="w-3 h-3 text-slate-400" />
                Cash {formatInr(metrics.cashCollected)}
              </span>
              <span className="inline-flex items-center gap-1">
                <Smartphone className="w-3 h-3 text-slate-400" />
                UPI {formatInr(metrics.upiCollected)}
              </span>
            </div>
          </div>

          <div className="bg-white border border-slate-200/80 rounded-3xl p-5 shadow-2xs space-y-2">
            <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
              <span>Pending Dues</span>
              <div className="w-8 h-8 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center">
                <Clock className="w-4 h-4" />
              </div>
            </div>
            <p className="text-2xl font-extrabold text-amber-600">
              {formatInr(metrics.pendingBalance)}
            </p>
            <p className="text-[11px] text-slate-400">
              Collectable at delivery
            </p>
          </div>

          <div className="bg-white border border-slate-200/80 rounded-3xl p-5 shadow-2xs space-y-2">
            <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
              <span>Active Orders</span>
              <div className="w-8 h-8 rounded-xl bg-slate-100 text-slate-700 flex items-center justify-center">
                <ShoppingBag className="w-4 h-4" />
              </div>
            </div>
            <p className="text-2xl font-extrabold text-slate-900">
              {metrics.activeOrdersCount}
            </p>
            <p className="text-[11px] text-slate-400">
              {metrics.inProcessCount} in process · {metrics.readyCount} ready on rack
            </p>
          </div>
        </div>
      )}

      {/* Stage Breakdown Card */}
      <div className="bg-white border border-slate-200/80 rounded-3xl p-5 sm:p-6 shadow-2xs space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-sm font-extrabold text-slate-900">
              Order Pipeline Breakdown
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Jump directly into filtered order views for {tenant?.name || 'your store'}
            </p>
          </div>
          {metrics.cancelledCount > 0 && (
            <span className="text-[11px] font-semibold text-slate-400 tabular-nums">
              {metrics.cancelledCount} cancelled
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 tabular-nums">
          {(
            [
              {
                title: 'In Process',
                count: metrics.inProcessCount,
                filter: 'IN_PROCESS' as OrderStatusFilter,
                desc: 'Garments currently being cleaned or finished',
              },
              {
                title: 'Ready on Rack',
                count: metrics.readyCount,
                filter: 'READY_FOR_PICKUP' as OrderStatusFilter,
                desc: 'Assigned to rack slots awaiting customer pickup',
              },
              {
                title: 'Delivered',
                count: metrics.deliveredCount,
                filter: 'DELIVERED' as OrderStatusFilter,
                desc: 'Completed and handed over to customers',
              },
            ] as const
          ).map((stage) => (
            <div
              key={stage.filter}
              className="rounded-2xl border border-slate-200/80 bg-[#F8FAFC] p-4 flex items-center justify-between gap-3"
            >
              <div className="space-y-1">
                <p className="text-xs font-bold text-slate-900">{stage.title}</p>
                <p className="text-xl font-extrabold text-[#4F46E5]">{stage.count}</p>
                <p className="text-[11px] text-slate-500">{stage.desc}</p>
              </div>

              {onJumpToOrders && (
                <button
                  type="button"
                  onClick={() => onJumpToOrders(stage.filter)}
                  className="p-2.5 rounded-xl border border-slate-200 bg-white hover:bg-indigo-50 hover:border-indigo-200 text-slate-700 transition shrink-0"
                  title={`View ${stage.title}`}
                >
                  <ArrowUpRight className="w-4 h-4" />
                </button>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};