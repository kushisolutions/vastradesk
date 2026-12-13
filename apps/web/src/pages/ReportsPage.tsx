import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  IndianRupee,
  ShoppingBag,
  Clock,
  CheckCircle2,
  RefreshCw,
  ArrowUpRight,
  Banknote,
  Smartphone,
  Zap,
  PackageCheck,
  Sparkles,
  TrendingUp,
  Download,
  FileSpreadsheet,
  FileText,
  Printer,
  ChevronDown,
  Users,
  Lightbulb,
  Lock,
} from 'lucide-react';
import { apiFetch } from '../lib/apiClient';
import { useLanguage } from '../lib/useLanguage';
import { tr, useCatalogTranslator } from '../lib/i18n';
import { OrderDatePeriod, OrderStatusFilter } from './OrdersPage';
import {
  exportReportCsv,
  exportReportExcel,
  exportReportPdfPrint,
  ExportOrderRow,
  ExportSummaryData,
} from '../lib/reportExport';

interface ReportsPageProps {
  tenant?: any;
  onJumpToOrders?: (filter: OrderStatusFilter) => void;
}

function formatInr(val: number): string {
  return `₹${Math.round(Number(val) || 0).toLocaleString('en-IN')}`;
}

function toIsoInputDate(d: Date): string {
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

function formatDisplayDate(raw?: string | null): string {
  if (!raw) return '—';
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}

export const ReportsPage: React.FC<ReportsPageProps> = ({
  tenant,
  onJumpToOrders,
}) => {
  const { lang } = useLanguage();
  const tCat = useCatalogTranslator(lang);
  const [orders, setOrders] = useState<any[]>([]);
  const [serverCounts, setServerCounts] = useState<Record<string, number> | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [lastSyncedAt, setLastSyncedAt] = useState<string>('');
  const [exportMenuOpen, setExportMenuOpen] = useState(false);

  const [datePeriod, setDatePeriod] = useState<OrderDatePeriod>('ALL');
  const [customFrom, setCustomFrom] = useState<string>(() => {
    const d = new Date();
    d.setDate(d.getDate() - 7);
    return toIsoInputDate(d);
  });
  const [customTo, setCustomTo] = useState<string>(() => toIsoInputDate(new Date()));

  const exportRef = useRef<HTMLDivElement | null>(null);

  const normalizedPlanTier = String(tenant?.planTier || 'TRIAL').toUpperCase();
  const hasFullAnalytics = normalizedPlanTier !== 'STARTER';

  useEffect(() => {
    if (!exportMenuOpen) return;
    const onDocClick = (e: MouseEvent) => {
      if (exportRef.current && !exportRef.current.contains(e.target as Node)) {
        setExportMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, [exportMenuOpen]);

  const buildReportUrl = useCallback(() => {
    const params = new URLSearchParams();
    params.set('limit', '200');
    params.set('offset', '0');
    if (datePeriod !== 'ALL') {
      params.set('period', datePeriod);
    }
    if (datePeriod === 'CUSTOM') {
      if (customFrom) params.set('from', customFrom);
      if (customTo) params.set('to', customTo);
    }
    return `/api/v1/orders?${params.toString()}`;
  }, [datePeriod, customFrom, customTo]);

  const loadReportData = useCallback(
    async (manual = false) => {
      if (manual) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }
      try {
        const res = await apiFetch(buildReportUrl()).catch(() => null);
        const list = Array.isArray(res)
          ? res
          : Array.isArray(res?.items)
            ? res.items
            : Array.isArray(res?.orders)
              ? res.orders
              : Array.isArray(res?.data)
                ? res.data
                : [];
        setOrders(list);
        if (res?.counts && typeof res.counts === 'object') {
          setServerCounts(res.counts);
        } else {
          setServerCounts(null);
        }
        setLastSyncedAt(
          new Date().toLocaleTimeString('en-IN', {
            hour: '2-digit',
            minute: '2-digit',
          }),
        );
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [buildReportUrl],
  );

  useEffect(() => {
    void loadReportData(false);
  }, [loadReportData]);

  const analytics = useMemo(() => {
    let grossRevenue = 0;
    let collectedAmount = 0;
    let cashCollected = 0;
    let upiCollected = 0;
    let pendingBalance = 0;
    let ordersWithDueCount = 0;
    let inProcessCount = 0;
    let readyCount = 0;
    let deliveredCount = 0;
    let cancelledCount = 0;
    let totalGarments = 0;
    let expressOrdersCount = 0;
    let expressRevenue = 0;
    let unassignedRackCount = 0;

    const serviceMap = new Map<
      string,
      { name: string; garments: number; revenue: number }
    >();
    const customerOrderCount = new Map<string, number>();
    const exportRows: ExportOrderRow[] = [];

    for (const o of orders) {
      const st = String(o.status || '').toUpperCase();
      const total = Number(o.totalAmount || 0);
      const paid = Number(o.paidAmount || 0);
      const due = Math.max(0, total - paid);
      const mode = String(o.paymentMode || o.advanceMode || 'UNPAID').toUpperCase();
      const expressFee = Number(o.expressFee || 0);
      const gstAmount = Number(o.gstAmount || 0);
      const items = Array.isArray(o.items) ? o.items : [];
      const orderGarments = items.reduce(
        (sum: number, it: any) => sum + Number(it.quantity || 1),
        0,
      );

      exportRows.push({
        orderNumber: o.orderNumber || o.id,
        createdAt: formatDisplayDate(o.createdAt),
        customerName: o.customer?.name || 'Customer',
        customerPhone: o.customer?.phone || '',
        status: st || 'IN_PROCESS',
        rackLocation: o.rackLocation || '—',
        garmentCount: orderGarments,
        expressFee,
        gstAmount,
        totalAmount: total,
        paidAmount: paid,
        balanceDue: due,
        paymentMode: paid > 0 ? mode : '—',
      });

      if (st === 'CANCELLED') {
        cancelledCount++;
        continue;
      }

      grossRevenue += total;
      collectedAmount += paid;
      pendingBalance += due;
      if (due > 0) ordersWithDueCount++;

      const isExpress = Boolean(o.expressDelivery) || expressFee > 0;
      if (isExpress) {
        expressOrdersCount++;
        expressRevenue += expressFee;
      }

      if (paid > 0) {
        if (mode === 'UPI') upiCollected += paid;
        else cashCollected += paid;
      }

      const customerKey = String(
        o.customer?.phone || o.customer?.id || o.customer?.name || '',
      ).trim();
      if (customerKey) {
        customerOrderCount.set(customerKey, (customerOrderCount.get(customerKey) || 0) + 1);
      }

      if (st === 'DELIVERED') {
        deliveredCount++;
      } else if (st === 'READY_FOR_PICKUP' || st === 'READY' || st === 'READY_ON_RACK') {
        readyCount++;
        if (!o.rackLocation) unassignedRackCount++;
      } else {
        inProcessCount++;
        if (!o.rackLocation) unassignedRackCount++;
      }

      totalGarments += orderGarments;

      for (const it of items) {
        const qty = Number(it.quantity || 1);
        const unitPrice = Number(it.unitPrice ?? it.service?.basePrice ?? 0);
        const lineRevenue = qty * unitPrice;

        const svcLabel =
          String(it.service?.serviceType || it.service?.category || 'General Service').trim() ||
          'General Service';
        const existing = serviceMap.get(svcLabel) || {
          name: svcLabel,
          garments: 0,
          revenue: 0,
        };
        existing.garments += qty;
        existing.revenue += lineRevenue;
        serviceMap.set(svcLabel, existing);
      }
    }

    const effectiveInProcess =
      serverCounts?.IN_PROCESS !== undefined ? Number(serverCounts.IN_PROCESS) : inProcessCount;
    const effectiveReady =
      serverCounts?.READY_FOR_PICKUP !== undefined
        ? Number(serverCounts.READY_FOR_PICKUP)
        : readyCount;
    const effectiveDelivered =
      serverCounts?.DELIVERED !== undefined ? Number(serverCounts.DELIVERED) : deliveredCount;
    const effectiveCancelled =
      serverCounts?.CANCELLED !== undefined ? Number(serverCounts.CANCELLED) : cancelledCount;

    const totalNonCancelledOrders =
      effectiveInProcess + effectiveReady + effectiveDelivered;

    const collectionRate =
      grossRevenue > 0 ? Math.min(100, Math.round((collectedAmount / grossRevenue) * 100)) : 0;

    const avgOrderValue =
      totalNonCancelledOrders > 0 ? Math.round(grossRevenue / totalNonCancelledOrders) : 0;

    const uniqueCustomers = customerOrderCount.size;
    let repeatCustomers = 0;
    customerOrderCount.forEach((cnt) => {
      if (cnt >= 2) repeatCustomers++;
    });
    const repeatRate =
      uniqueCustomers > 0 ? Math.round((repeatCustomers / uniqueCustomers) * 100) : 0;

    const upiSharePct =
      collectedAmount > 0 ? Math.round((upiCollected / collectedAmount) * 100) : 0;
    const cashSharePct = collectedAmount > 0 ? Math.max(0, 100 - upiSharePct) : 0;

    const serviceBreakdown = Array.from(serviceMap.values()).sort((a, b) => b.revenue - a.revenue);
    const serviceTotalRevenue = Math.max(
      1,
      serviceBreakdown.reduce((sum, s) => sum + s.revenue, 0),
    );

    const insights: Array<{
      title: string;
      detail: string;
      actionFilter?: OrderStatusFilter;
    }> = [];

    if (pendingBalance > 0) {
      insights.push({
        title: `Collect ${formatInr(pendingBalance)} in pending dues`,
        detail: `${ordersWithDueCount} ${
          ordersWithDueCount === 1 ? 'order has' : 'orders have'
        } unpaid balance—confirm collection during rack pickup.`,
        actionFilter: 'READY_FOR_PICKUP',
      });
    } else if (totalNonCancelledOrders > 0) {
      insights.push({
        title: '100% of billed revenue collected',
        detail: 'Zero pending receivables across active and delivered orders in this view.',
      });
    }

    if (unassignedRackCount > 0) {
      insights.push({
        title: `Assign racks to ${unassignedRackCount} active ${
          unassignedRackCount === 1 ? 'order' : 'orders'
        }`,
        detail: 'Tagging rack slots early prevents counter handover delays when customers arrive.',
        actionFilter: 'IN_PROCESS',
      });
    }

    if (serviceBreakdown.length > 0) {
      const topSvc = serviceBreakdown[0];
      const topPct = Math.round((topSvc.revenue / serviceTotalRevenue) * 100);
      insights.push({
        title: `${topSvc.name} leads revenue (${topPct}%)`,
        detail: `Generated ${formatInr(topSvc.revenue)} across ${topSvc.garments} items${
          expressOrdersCount > 0
            ? ` · ${expressOrdersCount} express orders (${formatInr(expressRevenue)} fees)`
            : ''
        }.`,
      });
    }

    const summary: ExportSummaryData = {
      storeName: tenant?.name || 'VastraDesk Store',
      storeCode: tenant?.storeCode,
      periodLabel:
        datePeriod === 'CUSTOM'
          ? `Custom (${customFrom} to ${customTo})`
          : datePeriod === 'ALL'
            ? 'All Time'
            : datePeriod.charAt(0) + datePeriod.slice(1).toLowerCase(),
      generatedAt: new Date().toLocaleString('en-IN'),
      grossRevenue,
      collectedAmount,
      cashCollected,
      upiCollected,
      pendingBalance,
      activeOrdersCount: effectiveInProcess + effectiveReady,
      inProcessCount: effectiveInProcess,
      readyCount: effectiveReady,
      deliveredCount: effectiveDelivered,
      cancelledCount: effectiveCancelled,
      totalGarments,
      avgOrderValue,
      collectionRate,
      uniqueCustomers,
      repeatCustomers,
    };

    return {
      grossRevenue,
      collectedAmount,
      cashCollected,
      upiCollected,
      pendingBalance,
      ordersWithDueCount,
      inProcessCount: effectiveInProcess,
      readyCount: effectiveReady,
      deliveredCount: effectiveDelivered,
      cancelledCount: effectiveCancelled,
      totalNonCancelledOrders,
      totalGarments,
      expressOrdersCount,
      expressRevenue,
      unassignedRackCount,
      activeOrdersCount: effectiveInProcess + effectiveReady,
      collectionRate,
      avgOrderValue,
      uniqueCustomers,
      repeatCustomers,
      repeatRate,
      upiSharePct,
      cashSharePct,
      serviceBreakdown,
      serviceTotalRevenue,
      insights: insights.slice(0, 3),
      summary,
      exportRows,
    };
  }, [orders, serverCounts, tenant, datePeriod, customFrom, customTo]);

  const periodTabs: Array<{ key: OrderDatePeriod; label: string }> = [
    { key: 'ALL', label: tr('All Time', lang) },
    { key: 'WEEKLY', label: tr('Weekly', lang) },
    { key: 'MONTHLY', label: tr('Monthly', lang) },
    { key: 'YEARLY', label: tr('Yearly', lang) },
    { key: 'CUSTOM', label: tr('Custom Range', lang) },
  ];

  const queueShortcuts: Array<{
    label: string;
    count: number;
    filter: OrderStatusFilter;
    tone: string;
  }> = [
    {
      label: 'In Process',
      count: analytics.inProcessCount,
      filter: 'IN_PROCESS',
      tone: 'text-amber-700 bg-amber-50 border-amber-200 hover:bg-amber-100/70',
    },
    {
      label: 'Ready on Rack',
      count: analytics.readyCount,
      filter: 'READY_FOR_PICKUP',
      tone: 'text-[#4F46E5] bg-indigo-50 border-indigo-200 hover:bg-indigo-100/70',
    },
    {
      label: 'Delivered',
      count: analytics.deliveredCount,
      filter: 'DELIVERED',
      tone: 'text-emerald-700 bg-emerald-50 border-emerald-200 hover:bg-emerald-100/70',
    },
    {
      label: 'Cancelled',
      count: analytics.cancelledCount,
      filter: 'CANCELLED',
      tone: 'text-rose-700 bg-rose-50 border-rose-200 hover:bg-rose-100/70',
    },
  ];

  return (
    <div className="max-w-[1440px] mx-auto px-3 sm:px-7 py-4 sm:py-6 space-y-5 sm:space-y-6 print:px-2 print:py-2 overflow-x-hidden">
      {/* Header, Period Selector & Export Controls */}
      <div className="flex flex-col xl:flex-row xl:items-center xl:justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-[28px] font-extrabold text-slate-900 tracking-tight">
            {tr('Reports & Insights', lang)}
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5 tabular-nums">
            {tr('Revenue, cash flow, turnaround & growth intelligence', lang)}
            {tenant?.name ? ` · ${tenant.name}` : ''}
            {lastSyncedAt ? ` · Synced ${lastSyncedAt}` : ''}
          </p>
        </div>

        <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-2 print:hidden w-full xl:w-auto">
          {hasFullAnalytics && (
            <div className="bg-white border border-slate-200/80 rounded-2xl p-1 flex items-center gap-1 overflow-x-auto sm:flex-wrap shadow-2xs">
              {periodTabs.map((p) => {
                const active = datePeriod === p.key;
                return (
                  <button
                    key={p.key}
                    type="button"
                    onClick={() => setDatePeriod(p.key)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 transition ${
                      active
                        ? 'bg-[#4F46E5] text-white shadow-2xs'
                        : 'text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    {p.label}
                  </button>
                );
              })}
            </div>
          )}

          <div className="grid grid-cols-2 sm:flex items-center gap-2 w-full sm:w-auto">
          {hasFullAnalytics && (
            <div ref={exportRef} className="relative">
              <button
                type="button"
                onClick={() => setExportMenuOpen((prev) => !prev)}
                className="w-full sm:w-auto px-3.5 py-2.5 rounded-2xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-bold text-slate-800 inline-flex items-center justify-center gap-1.5 shadow-2xs transition"
              >
                <Download className="w-3.5 h-3.5 text-[#4F46E5]" />
                <span>{tr('Export', lang)}</span>
                <ChevronDown
                  className={`w-3.5 h-3.5 text-slate-400 transition-transform ${
                    exportMenuOpen ? 'rotate-180' : ''
                  }`}
                />
              </button>

              {exportMenuOpen && (
                <div
                  role="menu"
                  className="absolute left-0 sm:left-auto sm:right-0 mt-2 w-56 rounded-2xl bg-white border border-slate-200 shadow-xl py-1.5 z-40"
                >
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setExportMenuOpen(false);
                      exportReportCsv(analytics.summary, analytics.exportRows);
                    }}
                    className="w-full px-3.5 py-2 text-left text-xs font-semibold text-slate-700 hover:bg-slate-50 flex items-center gap-2.5"
                  >
                    <FileText className="w-3.5 h-3.5 text-emerald-600" />
                    <span>{tr('Download CSV (.csv)', lang)}</span>
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setExportMenuOpen(false);
                      exportReportExcel(analytics.summary, analytics.exportRows);
                    }}
                    className="w-full px-3.5 py-2 text-left text-xs font-semibold text-slate-700 hover:bg-slate-50 flex items-center gap-2.5"
                  >
                    <FileSpreadsheet className="w-3.5 h-3.5 text-[#4F46E5]" />
                    <span>{tr('Download Excel (.xls)', lang)}</span>
                  </button>

                  <div className="my-1 border-t border-slate-100" />

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setExportMenuOpen(false);
                      exportReportPdfPrint();
                    }}
                    className="w-full px-3.5 py-2 text-left text-xs font-semibold text-slate-700 hover:bg-slate-50 flex items-center gap-2.5"
                  >
                    <Printer className="w-3.5 h-3.5 text-slate-600" />
                    <span>{tr('Print / Save as PDF', lang)}</span>
                  </button>
                </div>
              )}
            </div>
          )}

          <button
            type="button"
            onClick={() => loadReportData(true)}
            disabled={refreshing}
            className="w-full sm:w-auto px-3.5 py-2.5 rounded-2xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700 inline-flex items-center justify-center gap-1.5 shadow-2xs transition"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            <span>{tr('Refresh', lang)}</span>
          </button>
          </div>
        </div>
      </div>

      {hasFullAnalytics && datePeriod === 'CUSTOM' && (
        <div className="bg-white border border-slate-200/80 rounded-2xl px-4 py-3 flex flex-wrap items-center justify-start sm:justify-end gap-3 text-xs shadow-2xs print:hidden">
          <label className="flex items-center gap-2 font-semibold text-slate-700">
            <span>{tr('From', lang)}</span>
            <input
              type="date"
              value={customFrom}
              onChange={(e) => setCustomFrom(e.target.value)}
              className="px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-900 tabular-nums"
            />
          </label>
          <label className="flex items-center gap-2 font-semibold text-slate-700">
            <span>{tr('To', lang)}</span>
            <input
              type="date"
              value={customTo}
              onChange={(e) => setCustomTo(e.target.value)}
              className="px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-900 tabular-nums"
            />
          </label>
        </div>
      )}

      {/* Executive KPI Strip */}
      {loading ? (
        <div className="grid grid-cols-2 xl:grid-cols-4 gap-2.5 sm:gap-4">
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className="h-32 sm:h-36 rounded-2xl sm:rounded-3xl bg-slate-100 animate-pulse" />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-2 xl:grid-cols-4 gap-2.5 sm:gap-4 tabular-nums">
          <div className="bg-white border border-slate-200/80 rounded-2xl sm:rounded-3xl p-3.5 sm:p-5 shadow-2xs flex flex-col justify-between space-y-2.5 sm:space-y-3">
            <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
              <span>{tr('Gross Order Value', lang)}</span>
              <div className="w-9 h-9 rounded-2xl bg-indigo-50 text-[#4F46E5] flex items-center justify-center">
                <IndianRupee className="w-4 h-4" />
              </div>
            </div>
            <div>
              <p className="text-2xl sm:text-[26px] font-extrabold text-slate-900">
                {formatInr(analytics.grossRevenue)}
              </p>
              <p className="text-[11px] text-slate-500 mt-1">
                {analytics.totalGarments} {tr('garments', lang)} · {tr('Avg', lang)} {formatInr(analytics.avgOrderValue)}/{tr('order', lang)}
              </p>
            </div>
          </div>

          <div className="bg-white border border-slate-200/80 rounded-2xl sm:rounded-3xl p-3.5 sm:p-5 shadow-2xs flex flex-col justify-between space-y-2.5 sm:space-y-3">
            <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
              <span>{tr('Collected Payments', lang)}</span>
              <div className="w-9 h-9 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
                <CheckCircle2 className="w-4 h-4" />
              </div>
            </div>
            <div>
              <div className="flex items-baseline gap-2 flex-wrap">
                <p className="text-2xl sm:text-[26px] font-extrabold text-emerald-700">
                  {formatInr(analytics.collectedAmount)}
                </p>
                <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-[10px] font-bold">
                  {analytics.collectionRate}% {tr('collected', lang)}
                </span>
              </div>
              <div className="flex items-center gap-3 text-[11px] text-slate-500 mt-1.5">
                <span className="inline-flex items-center gap-1 font-medium">
                  <Banknote className="w-3.5 h-3.5 text-slate-400" />
                  {tr('Cash', lang)} {formatInr(analytics.cashCollected)}
                </span>
                <span className="inline-flex items-center gap-1 font-medium">
                  <Smartphone className="w-3.5 h-3.5 text-slate-400" />
                  UPI {formatInr(analytics.upiCollected)}
                </span>
              </div>
            </div>
          </div>

          <div className="bg-white border border-slate-200/80 rounded-2xl sm:rounded-3xl p-3.5 sm:p-5 shadow-2xs flex flex-col justify-between space-y-2.5 sm:space-y-3">
            <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
              <span>{tr('Pending Dues', lang)}</span>
              <div className="w-9 h-9 rounded-2xl bg-amber-50 text-amber-600 flex items-center justify-center">
                <Clock className="w-4 h-4" />
              </div>
            </div>
            <div>
              <p className="text-2xl sm:text-[26px] font-extrabold text-amber-600">
                {formatInr(analytics.pendingBalance)}
              </p>
              <p className="text-[11px] text-slate-500 mt-1">
                {analytics.ordersWithDueCount}{' '}
                {analytics.ordersWithDueCount === 1 ? tr('order collectable at pickup', lang) : tr('orders collectable at pickup', lang)}
              </p>
            </div>
          </div>

          <div className="bg-white border border-slate-200/80 rounded-2xl sm:rounded-3xl p-3.5 sm:p-5 shadow-2xs flex flex-col justify-between space-y-2.5 sm:space-y-3">
            <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
              <span>{tr('Active Orders', lang)}</span>
              <div className="w-9 h-9 rounded-2xl bg-slate-100 text-slate-700 flex items-center justify-center">
                <ShoppingBag className="w-4 h-4" />
              </div>
            </div>
            <div>
              <p className="text-2xl sm:text-[26px] font-extrabold text-slate-900">
                {analytics.activeOrdersCount}
              </p>
              <p className="text-[11px] text-slate-500 mt-1">
                {analytics.inProcessCount} {tr('in process', lang)} · {analytics.readyCount} {tr('ready on rack', lang)}
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Compact Queue Drill-Down Strip (Server-Aggregated Counts) */}
      {onJumpToOrders && (
        <div className="bg-white border border-slate-200/80 rounded-2xl px-4 py-3 shadow-2xs flex flex-wrap items-center justify-between gap-3 tabular-nums">
          <span className="text-xs font-bold text-slate-700">
            {tr('Jump to Orders Queue:', lang)}
          </span>
          <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2 w-full sm:w-auto">
            {queueShortcuts.map((q) => (
              <button
                key={q.filter}
                type="button"
                onClick={() => onJumpToOrders(q.filter)}
                className={`px-3 py-1.5 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 transition ${q.tone}`}
              >
                <span>
                  {q.label} ({q.count})
                </span>
                <ArrowUpRight className="w-3.5 h-3.5" />
              </button>
            ))}
          </div>
        </div>
      )}

      {!hasFullAnalytics ? (
        <div className="bg-white border border-amber-200/90 rounded-3xl p-6 shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 text-xs font-extrabold text-amber-800">
              <Lock className="w-4 h-4 text-amber-600" />
              <span>Owner Analytics &amp; Exports Included in Growth &amp; Pro</span>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">
              Your store is currently on <strong>Starter</strong>. Upgrade to{' '}
              <strong>Growth (₹1,499/mo)</strong> or <strong>Pro (₹2,499/mo)</strong> to unlock
              service mix breakdown, repeat customer retention, custom date ranges, and CSV/Excel/PDF exports.
            </p>
          </div>
        </div>
      ) : (
        <>
          {/* Owner Actionable Insights */}
          {!loading && analytics.insights.length > 0 && (
            <div className="bg-white border border-slate-200/80 rounded-3xl p-5 shadow-2xs space-y-3.5">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center">
                  <Lightbulb className="w-4 h-4" />
                </div>
                <div>
                  <h2 className="text-sm font-extrabold text-slate-900">
                    {tr('Owner Action Signals', lang)}
                  </h2>
                  <p className="text-[11px] text-slate-500">
                    {tr('Key levers for cash collection, counter speed, and service mix', lang)}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {analytics.insights.map((ins) => (
                  <div
                    key={ins.title}
                    className="rounded-2xl border border-slate-200/80 bg-[#F8FAFC] p-3.5 flex flex-col justify-between gap-2.5"
                  >
                    <div className="space-y-1">
                      <p className="text-xs font-extrabold text-slate-900">{ins.title}</p>
                      <p className="text-[11px] text-slate-600 leading-relaxed">{ins.detail}</p>
                    </div>
                    {ins.actionFilter && onJumpToOrders && (
                      <button
                        type="button"
                        onClick={() => onJumpToOrders(ins.actionFilter!)}
                        className="self-start text-[11px] font-bold text-[#4F46E5] hover:text-indigo-800 inline-flex items-center gap-1"
                      >
                        <span>{tr('Review queue', lang)}</span>
                        <ArrowUpRight className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Bottom Analytics Row: Service Mix + Retention & Operations */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 tabular-nums">
            <div className="lg:col-span-7 bg-white border border-slate-200/80 rounded-3xl p-5 sm:p-6 shadow-2xs space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-base font-extrabold text-slate-900">
                    {tr('Service Mix & Revenue Contribution', lang)}
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {tr('Garment volume, revenue share, and average rate per item', lang)}
                  </p>
                </div>
                <div className="w-9 h-9 rounded-2xl bg-indigo-50 text-[#4F46E5] flex items-center justify-center">
                  <Sparkles className="w-4 h-4" />
                </div>
              </div>

              {analytics.serviceBreakdown.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-200 p-6 text-center text-xs text-slate-400">
                  {tr('No billed garments in the selected date range yet.', lang)}
                </div>
              ) : (
                <div className="space-y-4">
                  {analytics.serviceBreakdown.map((svc) => {
                    const sharePct = Math.round(
                      (svc.revenue / analytics.serviceTotalRevenue) * 100,
                    );
                    const avgItemPrice =
                      svc.garments > 0 ? Math.round(svc.revenue / svc.garments) : 0;
                    return (
                      <div key={svc.name} className="space-y-1.5">
                        <div className="flex flex-wrap items-center justify-between gap-1.5 text-xs">
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="font-bold text-slate-800 truncate">{tCat(svc.name)}</span>
                            <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 text-[10px] font-bold">
                              {sharePct}% {tr('share', lang)}
                            </span>
                          </div>
                          <span className="text-slate-600 font-semibold shrink-0">
                            {svc.garments} {svc.garments === 1 ? tr('item', lang) : tr('items', lang)} · {tr('Avg', lang)}{' '}
                            {formatInr(avgItemPrice)} ·{' '}
                            <strong className="text-slate-900">{formatInr(svc.revenue)}</strong>
                          </span>
                        </div>
                        <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                          <div
                            style={{ width: `${Math.max(4, sharePct)}%` }}
                            className="h-full rounded-full bg-[#4F46E5]"
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="lg:col-span-5 bg-white border border-slate-200/80 rounded-3xl p-5 sm:p-6 shadow-2xs space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-base font-extrabold text-slate-900">
                    {tr('Operations, UPI & Retention', lang)}
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {tr('Channel mix, rack readiness, and repeat customer share', lang)}
                  </p>
                </div>
                <div className="w-9 h-9 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
                  <TrendingUp className="w-4 h-4" />
                </div>
              </div>

              <div className="space-y-2.5 text-xs">
                <div className="rounded-2xl border border-slate-200/80 bg-[#F8FAFC] px-4 py-3 flex items-center justify-between">
                  <span className="inline-flex items-center gap-2 font-semibold text-slate-700">
                    <Users className="w-4 h-4 text-indigo-600" />
                    {tr('Repeat Customers', lang)} ({analytics.repeatRate}%)
                  </span>
                  <span className="font-extrabold text-slate-900">
                    {analytics.repeatCustomers} / {analytics.uniqueCustomers}
                  </span>
                </div>

                <div className="rounded-2xl border border-slate-200/80 bg-[#F8FAFC] px-4 py-3 flex items-center justify-between">
                  <span className="inline-flex items-center gap-2 font-semibold text-slate-700">
                    <Smartphone className="w-4 h-4 text-emerald-600" />
                    {tr('UPI vs. Cash Share', lang)}
                  </span>
                  <span className="font-extrabold text-slate-900">
                    UPI {analytics.upiSharePct}% · {tr('Cash', lang)} {analytics.cashSharePct}%
                  </span>
                </div>

                <div className="rounded-2xl border border-slate-200/80 bg-[#F8FAFC] px-4 py-3 flex items-center justify-between">
                  <span className="inline-flex items-center gap-2 font-semibold text-slate-700">
                    <Zap className="w-4 h-4 text-amber-500" />
                    {tr('Express Orders & Fees', lang)}
                  </span>
                  <span className="font-extrabold text-slate-900">
                    {analytics.expressOrdersCount} ({formatInr(analytics.expressRevenue)})
                  </span>
                </div>

                <div className="rounded-2xl border border-slate-200/80 bg-[#F8FAFC] px-4 py-3 flex items-center justify-between">
                  <span className="inline-flex items-center gap-2 font-semibold text-slate-700">
                    <PackageCheck className="w-4 h-4 text-[#4F46E5]" />
                    {tr('Active Orders Awaiting Rack', lang)}
                  </span>
                  <span className="font-extrabold text-slate-900">
                    {analytics.unassignedRackCount}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
};