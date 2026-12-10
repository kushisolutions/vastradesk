import React, { useEffect, useMemo, useState } from 'react';
import {
  RefreshCw,
  Download,
  IndianRupee,
  Wallet,
  Clock,
  ShoppingBag,
  Sparkles,
  TrendingUp,
  ArrowUpRight,
} from 'lucide-react';
import { apiFetch } from '../lib/apiClient';
import { OrderStatusFilter } from './OrdersPage';

interface ReportsPageProps {
  tenant: any;
  onJumpToOrders?: (filter: OrderStatusFilter) => void;
}

type PeriodKey = 'WEEKLY' | 'MONTHLY' | 'QUARTERLY' | 'YEARLY' | 'CUSTOM';

function formatINR(amount: number): string {
  return `₹${Math.round(Number(amount) || 0).toLocaleString('en-IN')}`;
}

export const ReportsPage: React.FC<ReportsPageProps> = ({ tenant, onJumpToOrders }) => {
  const [period, setPeriod] = useState<PeriodKey>('WEEKLY');
  const [metricMode, setMetricMode] = useState<'REVENUE' | 'ORDERS'>('REVENUE');
  const [orders, setOrders] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const loadReportData = async (manual = false) => {
    if (manual) setRefreshing(true);
    else setLoading(true);
    try {
      const res = await apiFetch(`/api/v1/orders?period=${period}`);
      const list = Array.isArray(res) ? res : res?.orders || res?.data || [];
      setOrders(list);
    } catch {
      setOrders([]);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    loadReportData(false);
  }, [period]);

  const summary = useMemo(() => {
    const validOrders = orders.filter(
      (o) => String(o.status || '').toUpperCase() !== 'CANCELLED',
    );

    let totalBilled = 0;
    let totalCollected = 0;
    let totalPending = 0;
    let pendingOrdersCount = 0;
    let totalPieces = 0;
    let upiAmount = 0;
    let upiCount = 0;
    let cashAmount = 0;
    let cashCount = 0;

    let inProcessCount = 0;
    let readyCount = 0;
    let deliveredCount = 0;
    let agedRackCount = 0;

    for (const o of validOrders) {
      const amt = Number(o.totalAmount || 0);
      const paid = Number(o.paidAmount || 0);
      const bal = Math.max(0, amt - paid);

      totalBilled += amt;
      totalCollected += paid;
      totalPending += bal;
      if (bal > 0) pendingOrdersCount += 1;

      const items = Array.isArray(o.items) ? o.items : [];
      const pcs = items.reduce((s: number, it: any) => s + Number(it.quantity || 1), 0);
      totalPieces += pcs || 1;

      const mode = String(o.advanceMode || o.paymentMode || 'CASH').toUpperCase();
      if (paid > 0) {
        if (mode === 'UPI') {
          upiAmount += paid;
          upiCount += 1;
        } else {
          cashAmount += paid;
          cashCount += 1;
        }
      }

      const st = String(o.status || 'IN_PROCESS').toUpperCase();
      if (st === 'DELIVERED') {
        deliveredCount += 1;
      } else if (st === 'READY' || st === 'READY_ON_RACK') {
        readyCount += 1;
        const createdTime = new Date(o.createdAt || Date.now()).getTime();
        const ageDays = (Date.now() - createdTime) / (1000 * 60 * 60 * 24);
        if (ageDays >= 3) agedRackCount += 1;
      } else {
        inProcessCount += 1;
      }
    }

    const avgBillSize =
      validOrders.length > 0 ? Math.round(totalBilled / validOrders.length) : 0;
    const collectionRate =
      totalBilled > 0 ? Math.round((totalCollected / totalBilled) * 100) : 0;
    const totalPayments = upiAmount + cashAmount;
    const upiShare =
      totalPayments > 0 ? Math.round((upiAmount / totalPayments) * 100) : 0;
    const cashShare =
      totalPayments > 0 ? Math.max(0, 100 - upiShare) : 0;

    // Build 7-day trend points with continuous date ticks
    const days: Array<{
      key: string;
      label: string;
      billed: number;
      collected: number;
      ordersCount: number;
      piecesCount: number;
    }> = [];

    for (let i = 6; i >= 0; i -= 1) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const isoKey = d.toISOString().split('T')[0];
      const label = d.toLocaleDateString('en-GB', {
        day: '2-digit',
        month: 'short',
      });

      const dayOrders = validOrders.filter((o) => {
        const cDate = o.createdAt ? new Date(o.createdAt).toISOString().split('T')[0] : '';
        return cDate === isoKey;
      });

      const dayBilled = dayOrders.reduce((s, o) => s + Number(o.totalAmount || 0), 0);
      const dayCollected = dayOrders.reduce((s, o) => s + Number(o.paidAmount || 0), 0);
      const dayPcs = dayOrders.reduce((s, o) => {
        const its = Array.isArray(o.items) ? o.items : [];
        return s + (its.reduce((acc: number, x: any) => acc + Number(x.quantity || 1), 0) || 1);
      }, 0);

      days.push({
        key: isoKey,
        label,
        billed: dayBilled,
        collected: dayCollected,
        ordersCount: dayOrders.length,
        piecesCount: dayPcs,
      });
    }

    return {
      orderCount: validOrders.length,
      totalBilled,
      totalCollected,
      totalPending,
      pendingOrdersCount,
      totalPieces,
      avgBillSize,
      collectionRate,
      upiAmount,
      upiCount,
      upiShare,
      cashAmount,
      cashCount,
      cashShare,
      inProcessCount,
      readyCount,
      deliveredCount,
      agedRackCount,
      days,
    };
  }, [orders]);

  const maxChartVal = useMemo(() => {
    const vals = summary.days.map((d) =>
      metricMode === 'REVENUE' ? Math.max(d.billed, d.collected) : d.ordersCount,
    );
    return Math.max(1, ...vals);
  }, [summary.days, metricMode]);

  const handleExportCsv = () => {
    const header = 'Order Number,Customer,Phone,Status,Total Amount,Paid Amount,Balance Due\n';
    const body = orders
      .map((o) => {
        const total = Number(o.totalAmount || 0);
        const paid = Number(o.paidAmount || 0);
        const bal = Math.max(0, total - paid);
        return [
          o.orderNumber || '',
          `"${String(o.customer?.name || o.customerName || '').replace(/"/g, '""')}"`,
          o.customer?.phone || o.customerPhone || '',
          o.status || '',
          total,
          paid,
          bal,
        ].join(',');
      })
      .join('\n');

    const blob = new Blob([header + body], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `vastradesk-report-${period.toLowerCase()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-6">
      {/* Header + Period Controls */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
            Reports &amp; Store Insights
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            {tenant?.name || 'Store'} · Live billing, payment mix, and rack turnover overview
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center rounded-xl bg-slate-100 dark:bg-slate-800 p-1 overflow-x-auto max-w-full">
            {(
              [
                ['WEEKLY', 'Weekly'],
                ['MONTHLY', 'Monthly'],
                ['QUARTERLY', 'Quarterly'],
                ['YEARLY', 'Yearly'],
                ['CUSTOM', 'Custom'],
              ] as Array<[PeriodKey, string]>
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setPeriod(key)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition ${
                  period === key
                    ? 'bg-indigo-600 text-white shadow-2xs'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => loadReportData(true)}
            disabled={refreshing}
            className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-50"
            aria-label="Refresh reports"
          >
            <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin' : ''}`} />
          </button>

          <button
            type="button"
            onClick={handleExportCsv}
            className="px-3.5 py-2 rounded-xl bg-slate-900 dark:bg-indigo-600 hover:bg-slate-800 text-white text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Download Report</span>
          </button>
        </div>
      </div>

      {/* Top 4 KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-3xl p-5 shadow-2xs space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">Total Billed Sales</span>
            <span className="w-8 h-8 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 flex items-center justify-center">
              <IndianRupee className="w-4 h-4" />
            </span>
          </div>
          <p className="text-2xl font-extrabold text-slate-900 dark:text-white tabular-nums">
            {formatINR(summary.totalBilled)}
          </p>
          <p className="text-[11px] text-slate-400 tabular-nums">
            Avg bill size: {formatINR(summary.avgBillSize)}
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-3xl p-5 shadow-2xs space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">Collected Revenue</span>
            <span className="w-8 h-8 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 flex items-center justify-center">
              <Wallet className="w-4 h-4" />
            </span>
          </div>
          <p className="text-2xl font-extrabold text-emerald-600 dark:text-emerald-400 tabular-nums">
            {formatINR(summary.totalCollected)}
          </p>
          <p className="text-[11px] text-slate-400 tabular-nums">
            Collection rate: {summary.collectionRate}% of billed
          </p>
        </div>

        <button
          type="button"
          onClick={() => onJumpToOrders?.('ALL_ACTIVE')}
          className="text-left bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 hover:border-amber-300 rounded-3xl p-5 shadow-2xs space-y-2 transition"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">Pending Balance</span>
            <span className="w-8 h-8 rounded-xl bg-amber-50 dark:bg-amber-950/60 text-amber-600 flex items-center justify-center">
              <Clock className="w-4 h-4" />
            </span>
          </div>
          <div className="flex items-baseline justify-between gap-2">
            <p className="text-2xl font-extrabold text-amber-600 dark:text-amber-400 tabular-nums">
              {formatINR(summary.totalPending)}
            </p>
            <span className="text-[11px] font-semibold text-amber-700 dark:text-amber-300 inline-flex items-center gap-0.5 tabular-nums">
              {summary.pendingOrdersCount} due
              <ArrowUpRight className="w-3 h-3" />
            </span>
          </div>
          <p className="text-[11px] text-slate-400">
            Payable at counter or via customer UPI link
          </p>
        </button>

        <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-3xl p-5 shadow-2xs space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">Orders &amp; Garments</span>
            <span className="w-8 h-8 rounded-xl bg-purple-50 dark:bg-purple-950/60 text-purple-600 flex items-center justify-center">
              <ShoppingBag className="w-4 h-4" />
            </span>
          </div>
          <p className="text-2xl font-extrabold text-slate-900 dark:text-white tabular-nums">
            {summary.orderCount}{' '}
            <span className="text-xs font-semibold text-slate-400">
              ({summary.totalPieces} pcs)
            </span>
          </p>
          <p className="text-[11px] text-slate-400">
            Active &amp; completed counter bills
          </p>
        </div>
      </div>

      {/* Middle Grid: Performance Trend (7 cols) + Payment Mix & Floor Status (5 cols) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-3xl p-5 sm:p-6 shadow-2xs space-y-5">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                Performance Trend
              </h2>
              <p className="text-xs text-slate-400">
                Last 7 days daily billing &amp; collection
              </p>
            </div>

            <div className="inline-flex rounded-xl bg-slate-100 dark:bg-slate-800 p-0.5 text-xs font-semibold">
              <button
                type="button"
                onClick={() => setMetricMode('REVENUE')}
                className={`px-3 py-1 rounded-lg transition ${
                  metricMode === 'REVENUE'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-2xs'
                    : 'text-slate-500'
                }`}
              >
                Revenue (₹)
              </button>
              <button
                type="button"
                onClick={() => setMetricMode('ORDERS')}
                className={`px-3 py-1 rounded-lg transition ${
                  metricMode === 'ORDERS'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-2xs'
                    : 'text-slate-500'
                }`}
              >
                Orders
              </button>
            </div>
          </div>

          {loading ? (
            <div className="h-52 rounded-2xl bg-slate-100 dark:bg-slate-800 animate-pulse" />
          ) : (
            <div className="space-y-3">
              <div className="h-52 flex items-end justify-between gap-2 sm:gap-4 pt-6 px-2 border-b border-slate-100 dark:border-slate-800">
                {summary.days.map((day) => {
                  const val = metricMode === 'REVENUE' ? day.billed : day.ordersCount;
                  const pct = Math.max(4, Math.round((val / maxChartVal) * 100));
                  return (
                    <div
                      key={day.key}
                      className="flex-1 flex flex-col items-center gap-2 h-full justify-end group"
                    >
                      <span className="text-[10px] font-bold text-slate-500 opacity-0 group-hover:opacity-100 transition tabular-nums">
                        {metricMode === 'REVENUE' ? formatINR(day.billed) : `${day.ordersCount}`}
                      </span>
                      <div
                        style={{ height: `${pct}%` }}
                        className="w-full max-w-[34px] rounded-t-xl bg-indigo-600/90 group-hover:bg-indigo-600 transition-all"
                      />
                    </div>
                  );
                })}
              </div>

              <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-medium text-slate-500 tabular-nums">
                {summary.days.map((day) => (
                  <span key={day.key} className="truncate">
                    {day.label}
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="lg:col-span-5 space-y-5">
          {/* Payment Collection Mix */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-3xl p-5 shadow-2xs space-y-4">
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">
              Payment Collection Mix
            </h2>

            <div className="h-2 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden flex">
              <div
                style={{ width: `${summary.upiShare}%` }}
                className="bg-indigo-600 h-full transition-all"
              />
              <div
                style={{ width: `${summary.cashShare}%` }}
                className="bg-emerald-500 h-full transition-all"
              />
            </div>

            <div className="grid grid-cols-2 gap-3 tabular-nums">
              <div className="rounded-2xl bg-indigo-50/60 dark:bg-indigo-950/30 p-3.5">
                <p className="text-xs font-semibold text-indigo-700 dark:text-indigo-300">
                  UPI Digital
                </p>
                <p className="text-base font-extrabold text-slate-900 dark:text-white mt-0.5">
                  {formatINR(summary.upiAmount)}
                </p>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  {summary.upiCount} payments ({summary.upiShare}%)
                </p>
              </div>

              <div className="rounded-2xl bg-emerald-50/60 dark:bg-emerald-950/30 p-3.5">
                <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                  Counter Cash
                </p>
                <p className="text-base font-extrabold text-slate-900 dark:text-white mt-0.5">
                  {formatINR(summary.cashAmount)}
                </p>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  {summary.cashCount} payments ({summary.cashShare}%)
                </p>
              </div>
            </div>
          </div>

          {/* Live Floor & Rack Status */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-3xl p-5 shadow-2xs space-y-3.5">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                Live Floor &amp; Rack Status
              </h2>
              <button
                type="button"
                onClick={() => onJumpToOrders?.('READY')}
                className="text-xs font-semibold text-indigo-600 hover:underline"
              >
                Open Racks →
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2.5 tabular-nums">
              <button
                type="button"
                onClick={() => onJumpToOrders?.('IN_PROCESS')}
                className="text-left rounded-2xl bg-slate-50 dark:bg-slate-800/70 p-3 hover:bg-slate-100 transition"
              >
                <p className="text-[11px] font-medium text-slate-500">In Process</p>
                <p className="text-lg font-extrabold text-slate-900 dark:text-white mt-0.5">
                  {summary.inProcessCount}
                </p>
              </button>

              <button
                type="button"
                onClick={() => onJumpToOrders?.('READY')}
                className="text-left rounded-2xl bg-amber-50/70 dark:bg-amber-950/30 p-3 hover:bg-amber-100/70 transition"
              >
                <p className="text-[11px] font-medium text-amber-700 dark:text-amber-300">
                  Ready on Rack
                </p>
                <p className="text-lg font-extrabold text-amber-700 dark:text-amber-300 mt-0.5">
                  {summary.readyCount}
                </p>
              </button>

              <button
                type="button"
                onClick={() => onJumpToOrders?.('DELIVERED')}
                className="text-left rounded-2xl bg-emerald-50/70 dark:bg-emerald-950/30 p-3 hover:bg-emerald-100/70 transition"
              >
                <p className="text-[11px] font-medium text-emerald-700 dark:text-emerald-300">
                  Delivered
                </p>
                <p className="text-lg font-extrabold text-emerald-700 dark:text-emerald-300 mt-0.5">
                  {summary.deliveredCount}
                </p>
              </button>

              <button
                type="button"
                onClick={() => onJumpToOrders?.('READY')}
                className="text-left rounded-2xl bg-rose-50/70 dark:bg-rose-950/30 p-3 hover:bg-rose-100/70 transition"
              >
                <p className="text-[11px] font-medium text-rose-700 dark:text-rose-300">
                  3+ Days on Rack
                </p>
                <p className="text-lg font-extrabold text-rose-700 dark:text-rose-300 mt-0.5">
                  {summary.agedRackCount}
                </p>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Smart Business Growth Insights */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-3xl p-5 sm:p-6 shadow-2xs space-y-4">
        <div className="flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-indigo-600" />
          <h2 className="text-base font-bold text-slate-900 dark:text-white">
            Smart Business Growth Insights
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
          <div className="rounded-2xl border border-slate-100 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/40 p-4 space-y-1">
            <p className="font-bold text-indigo-700 dark:text-indigo-300 inline-flex items-center gap-1.5 tabular-nums">
              <TrendingUp className="w-3.5 h-3.5" />
              {formatINR(summary.totalPending)} pending across {summary.pendingOrdersCount}{' '}
              {summary.pendingOrdersCount === 1 ? 'order' : 'orders'}
            </p>
            <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
              Collecting a partial advance at Counter Billing and sharing digital receipt links on
              WhatsApp speeds up rack pickups and improves cash flow.
            </p>
          </div>

          <div className="rounded-2xl border border-slate-100 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/40 p-4 space-y-1">
            <p className="font-bold text-indigo-700 dark:text-indigo-300 inline-flex items-center gap-1.5">
              <TrendingUp className="w-3.5 h-3.5" />
              Faster counter pickups with rack tagging
            </p>
            <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
              Assigning a rack code as soon as garments finish pressing or washing cuts customer
              handover time at the counter.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};