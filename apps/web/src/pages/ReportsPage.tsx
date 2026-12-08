import React, { useEffect, useState } from 'react';
import {
  TrendingUp,
  TrendingDown,
  IndianRupee,
  ShoppingBag,
  Users,
  Clock,
  Award,
  Sparkles,
  Download,
  Calendar,
  CheckCircle2,
  AlertTriangle,
  MessageCircle,
  Zap,
  Wallet,
  Loader2,
  RefreshCw,
  FileText,
  FileSpreadsheet,
  ChevronDown,
} from 'lucide-react';
import { apiFetch } from '../lib/apiClient';

type RangeKey = 'weekly' | 'monthly' | 'quarterly' | 'yearly' | 'custom';

interface ReportsPageProps {
  tenant?: any;
  onNavigate?: (path: string) => void;
}

export const ReportsPage: React.FC<ReportsPageProps> = ({ tenant, onNavigate }) => {
  const [range, setRange] = useState<RangeKey>('monthly');
  const [customStart, setCustomStart] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() - 14);
    return d.toISOString().split('T')[0];
  });
  const [customEnd, setCustomEnd] = useState(() => new Date().toISOString().split('T')[0]);

  const [report, setReport] = useState<any | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Interactive chart toggle & hovered bar index
  const [chartMetric, setChartMetric] = useState<'revenue' | 'volume'>('revenue');
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const [exportMenuOpen, setExportMenuOpen] = useState(false);

  const loadReport = async (selectedRange: RangeKey = range) => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({ range: selectedRange });
      if (selectedRange === 'custom') {
        params.set('startDate', customStart);
        params.set('endDate', customEnd);
      }
      const data = await apiFetch(`/api/v1/store/reports?${params.toString()}`);
      setReport(data);
    } catch (err: any) {
      setError(err?.message || 'Could not load store reports.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (range !== 'custom') {
      loadReport(range);
    }
  }, [range]);

  const handleApplyCustom = (e: React.FormEvent) => {
    e.preventDefault();
    loadReport('custom');
  };

  const formatPeriodLabel = () => {
    if (!report?.period) return '';
    const s = new Date(report.period.startDate).toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
    const e = new Date(report.period.endDate).toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
    return `${s} to ${e}`;
  };

  // 1. Formatted Executive PDF Report (Print-to-PDF window)
  const handleDownloadPdf = () => {
    if (!report) return;
    setExportMenuOpen(false);

    const storeTitle = tenant?.name || 'VastraDesk Store';
    const storeCode = tenant?.storeCode ? ` (${tenant.storeCode})` : '';
    const periodText = formatPeriodLabel();
    const generatedAt = new Date().toLocaleString('en-IN');

    const garmentRows = (report.smartMetrics.topGarments || [])
      .map(
        (g: any) => `
        <tr>
          <td><strong>${g.itemName}</strong></td>
          <td>${g.serviceType}</td>
          <td style="text-align:right;">${g.pieces}</td>
          <td style="text-align:right;"><strong>₹${Number(g.revenue).toLocaleString('en-IN')}</strong></td>
        </tr>`,
      )
      .join('');

    const customerRows = (report.smartMetrics.topCustomers || [])
      .map(
        (c: any) => `
        <tr>
          <td><strong>${c.name}</strong></td>
          <td>${c.phone || '—'}</td>
          <td style="text-align:right;">${c.orders}</td>
          <td style="text-align:right;">${c.garments}</td>
          <td style="text-align:right;"><strong>₹${Number(c.spend).toLocaleString('en-IN')}</strong></td>
        </tr>`,
      )
      .join('');

    const trendRows = (report.trendSeries || [])
      .map(
        (b: any) => `
        <tr>
          <td>${b.label}</td>
          <td style="text-align:right;">${b.orders}</td>
          <td style="text-align:right;">${b.garments}</td>
          <td style="text-align:right;">₹${Number(b.billed).toLocaleString('en-IN')}</td>
          <td style="text-align:right;"><strong>₹${Number(b.collected).toLocaleString('en-IN')}</strong></td>
        </tr>`,
      )
      .join('');

    const insightItems = (report.insights || [])
      .map(
        (ins: any) => `
        <div class="insight-box">
          <div class="insight-title">${ins.title}</div>
          <div class="insight-detail">${ins.detail}</div>
        </div>`,
      )
      .join('');

    const html = `<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <title>${storeTitle} - ${report.range.toUpperCase()} Performance Report</title>
  <style>
    * { box-sizing: border-box; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; }
    body { margin: 0; padding: 28px; color: #0f172a; background: #ffffff; font-size: 12px; }
    .header { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #4f46e5; padding-bottom: 14px; margin-bottom: 20px; }
    .brand { font-size: 20px; font-weight: 800; color: #1e1b4b; }
    .sub { color: #64748b; font-size: 11px; margin-top: 3px; }
    .badge { display: inline-block; background: #eef2ff; color: #4338ca; font-weight: 700; padding: 4px 10px; border-radius: 999px; font-size: 10px; text-transform: uppercase; }
    .kpi-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 12px; margin-bottom: 20px; }
    .kpi { border: 1px solid #e2e8f0; border-radius: 12px; padding: 12px; background: #f8fafc; }
    .kpi-label { font-size: 10px; text-transform: uppercase; color: #64748b; font-weight: 700; }
    .kpi-val { font-size: 18px; font-weight: 800; color: #0f172a; margin: 4px 0; }
    .kpi-sub { font-size: 10px; color: #475569; }
    h2 { font-size: 13px; text-transform: uppercase; letter-spacing: 0.04em; color: #334155; margin: 20px 0 8px; border-bottom: 1px solid #e2e8f0; padding-bottom: 4px; }
    table { width: 100%; border-collapse: collapse; margin-bottom: 14px; }
    th { background: #f1f5f9; text-align: left; padding: 7px 9px; font-size: 10px; text-transform: uppercase; color: #475569; border-bottom: 1px solid #cbd5e1; }
    td { padding: 7px 9px; border-bottom: 1px solid #f1f5f9; font-size: 11px; }
    .two-col { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; }
    .insight-box { border-left: 3px solid #4f46e5; background: #f8fafc; padding: 8px 12px; margin-bottom: 8px; border-radius: 0 8px 8px 0; }
    .insight-title { font-weight: 700; font-size: 11px; color: #0f172a; }
    .insight-detail { font-size: 10.5px; color: #475569; margin-top: 2px; }
    .footer { margin-top: 24px; padding-top: 10px; border-top: 1px solid #e2e8f0; font-size: 10px; color: #94a3b8; display: flex; justify-content: space-between; }
    @media print { body { padding: 12px; } }
  </style>
</head>
<body>
  <div class="header">
    <div>
      <div class="brand">${storeTitle}${storeCode}</div>
      <div class="sub">Store Performance &amp; Business Insights Report · ${periodText}</div>
    </div>
    <div style="text-align:right;">
      <span class="badge">${report.range} Report</span>
      <div class="sub" style="margin-top:6px;">Generated: ${generatedAt}</div>
    </div>
  </div>

  <div class="kpi-grid">
    <div class="kpi">
      <div class="kpi-label">Total Billed Sales</div>
      <div class="kpi-val">₹${Number(report.kpis.grossBilled).toLocaleString('en-IN')}</div>
      <div class="kpi-sub">Avg Bill: ₹${report.kpis.avgOrderValue} (${report.kpis.grossBilledDelta >= 0 ? '+' : ''}${report.kpis.grossBilledDelta}%)</div>
    </div>
    <div class="kpi">
      <div class="kpi-label">Collected Revenue</div>
      <div class="kpi-val" style="color:#059669;">₹${Number(report.kpis.collectedRevenue).toLocaleString('en-IN')}</div>
      <div class="kpi-sub">Collection Rate: ${report.kpis.collectionRate}% · UPI ${report.payments.upiSharePct}%</div>
    </div>
    <div class="kpi">
      <div class="kpi-label">Pending Pickup Balance</div>
      <div class="kpi-val" style="color:#d97706;">₹${Number(report.kpis.pendingBalance).toLocaleString('en-IN')}</div>
      <div class="kpi-sub">${report.kpis.unpaidOrdersCount} orders awaiting settlement</div>
    </div>
    <div class="kpi">
      <div class="kpi-label">Orders &amp; Garments</div>
      <div class="kpi-val">${report.kpis.orderCount} (${report.kpis.totalGarments} pcs)</div>
      <div class="kpi-sub">Repeat Customers: ${report.smartMetrics.repeatRate}% · On-Time: ${report.operations.onTimeRate}%</div>
    </div>
  </div>

  <div class="two-col">
    <div>
      <h2>Payment &amp; Operations Summary</h2>
      <table>
        <tr><td>UPI Digital Collections (${report.payments.upiCount})</td><td style="text-align:right;"><strong>₹${Number(report.payments.upiAmount).toLocaleString('en-IN')}</strong></td></tr>
        <tr><td>Counter Cash Collections (${report.payments.cashCount})</td><td style="text-align:right;"><strong>₹${Number(report.payments.cashAmount).toLocaleString('en-IN')}</strong></td></tr>
        <tr><td>Active / Repeat / New Customers</td><td style="text-align:right;"><strong>${report.smartMetrics.uniqueCustomers} / ${report.smartMetrics.repeatCustomers} / ${report.smartMetrics.newCustomers}</strong></td></tr>
        <tr><td>Busiest Day &amp; Peak Hours</td><td style="text-align:right;"><strong>${report.smartMetrics.peakDay} · ${report.smartMetrics.peakTimeSlot}</strong></td></tr>
        <tr><td>Express (1.5×) Orders Revenue</td><td style="text-align:right;"><strong>₹${Number(report.smartMetrics.expressRevenue).toLocaleString('en-IN')} (${report.smartMetrics.expressOrdersCount})</strong></td></tr>
      </table>
    </div>
    <div>
      <h2>Top Revenue Garments</h2>
      <table>
        <thead><tr><th>Garment</th><th>Service</th><th style="text-align:right;">Pcs</th><th style="text-align:right;">Revenue</th></tr></thead>
        <tbody>${garmentRows || '<tr><td colspan="4">No garment data</td></tr>'}</tbody>
      </table>
    </div>
  </div>

  ${insightItems ? `<h2>Smart Business Growth Insights</h2>${insightItems}` : ''}

  <h2>Top Customers by Spend</h2>
  <table>
    <thead><tr><th>Customer</th><th>Mobile</th><th style="text-align:right;">Orders</th><th style="text-align:right;">Garments</th><th style="text-align:right;">Total Spend</th></tr></thead>
    <tbody>${customerRows || '<tr><td colspan="5">No customer data</td></tr>'}</tbody>
  </table>

  <h2>Period Breakdown</h2>
  <table>
    <thead><tr><th>Date / Period</th><th style="text-align:right;">Orders</th><th style="text-align:right;">Garments</th><th style="text-align:right;">Billed (₹)</th><th style="text-align:right;">Collected (₹)</th></tr></thead>
    <tbody>${trendRows}</tbody>
  </table>

  <div class="footer">
    <span>Powered by VastraDesk Cloud POS</span>
    <span>Confidential Store Owner Report</span>
  </div>
  <script>window.onload = function() { window.print(); };</script>
</body>
</html>`;

    const win = window.open('', '_blank', 'width=960,height=800');
    if (win) {
      win.document.open();
      win.document.write(html);
      win.document.close();
    } else {
      alert('Please allow pop-ups in your browser to generate the PDF report.');
    }
  };

  // 2. Formatted Excel Spreadsheet (.xls)
  const handleDownloadExcel = () => {
    if (!report) return;
    setExportMenuOpen(false);

    const storeTitle = tenant?.name || 'VastraDesk Store';
    const tableHtml = `
      <html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel" xmlns="http://www.w3.org/TR/REC-html40">
      <head><meta charset="utf-8" /></head>
      <body>
        <table border="1">
          <tr><th colspan="5" style="background:#4F46E5;color:#FFFFFF;font-size:14pt;">${storeTitle} — ${report.range.toUpperCase()} Performance Report</th></tr>
          <tr><td colspan="5">Period: ${formatPeriodLabel()}</td></tr>
          <tr><td colspan="5"></td></tr>
          <tr style="background:#EEF2FF;font-weight:bold;"><th>Metric</th><th>Current Period</th><th>Growth vs Prior</th><th>Notes</th><th></th></tr>
          <tr><td>Total Billed Sales</td><td>₹${report.kpis.grossBilled}</td><td>${report.kpis.grossBilledDelta}%</td><td>Avg Bill ₹${report.kpis.avgOrderValue}</td><td></td></tr>
          <tr><td>Collected Revenue</td><td>₹${report.kpis.collectedRevenue}</td><td>${report.kpis.collectedRevenueDelta}%</td><td>Collection Rate ${report.kpis.collectionRate}%</td><td></td></tr>
          <tr><td>Pending Balance</td><td>₹${report.kpis.pendingBalance}</td><td>—</td><td>${report.kpis.unpaidOrdersCount} orders due</td><td></td></tr>
          <tr><td>Total Orders</td><td>${report.kpis.orderCount}</td><td>${report.kpis.orderCountDelta}%</td><td>${report.kpis.totalGarments} total garments</td><td></td></tr>
          <tr><td>UPI Collections</td><td>₹${report.payments.upiAmount}</td><td>—</td><td>${report.payments.upiCount} txns (${report.payments.upiSharePct}%)</td><td></td></tr>
          <tr><td>Cash Collections</td><td>₹${report.payments.cashAmount}</td><td>—</td><td>${report.payments.cashCount} txns</td><td></td></tr>
          <tr><td>Customer Retention</td><td>${report.smartMetrics.repeatRate}%</td><td>—</td><td>${report.smartMetrics.repeatCustomers} repeat / ${report.smartMetrics.uniqueCustomers} active</td><td></td></tr>
          <tr><td colspan="5"></td></tr>
          <tr style="background:#1E293B;color:#FFFFFF;font-weight:bold;"><th>Date / Period</th><th>Orders</th><th>Garments</th><th>Billed (₹)</th><th>Collected (₹)</th></tr>
          ${(report.trendSeries || [])
            .map(
              (b: any) =>
                `<tr><td>${b.label}</td><td>${b.orders}</td><td>${b.garments}</td><td>${b.billed}</td><td>${b.collected}</td></tr>`,
            )
            .join('')}
          <tr><td colspan="5"></td></tr>
          <tr style="background:#1E293B;color:#FFFFFF;font-weight:bold;"><th>Top Garment</th><th>Service Type</th><th>Pieces</th><th>Revenue (₹)</th><th></th></tr>
          ${(report.smartMetrics.topGarments || [])
            .map(
              (g: any) =>
                `<tr><td>${g.itemName}</td><td>${g.serviceType}</td><td>${g.pieces}</td><td>${g.revenue}</td><td></td></tr>`,
            )
            .join('')}
        </table>
      </body>
      </html>`;

    const blob = new Blob(['\uFEFF', tableHtml], {
      type: 'application/vnd.ms-excel;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `VastraDesk-${report.range}-Report-${new Date().toISOString().split('T')[0]}.xls`;
    link.click();
    URL.revokeObjectURL(url);
  };

  // 3. Clean Accounting CSV (.csv with UTF-8 BOM)
  const handleExportCsv = () => {
    if (!report) return;
    setExportMenuOpen(false);
    const rows: string[][] = [
      ['VastraDesk Store Performance Report'],
      ['Store', tenant?.name || 'Store'],
      ['Range', report.range.toUpperCase()],
      ['Period', formatPeriodLabel()],
      [],
      ['KPI', 'Value'],
      ['Gross Billed (INR)', String(report.kpis.grossBilled)],
      ['Collected Revenue (INR)', String(report.kpis.collectedRevenue)],
      ['Pending Balance (INR)', String(report.kpis.pendingBalance)],
      ['Collection Rate (%)', String(report.kpis.collectionRate)],
      ['Total Orders', String(report.kpis.orderCount)],
      ['Total Garments', String(report.kpis.totalGarments)],
      ['Average Order Value (INR)', String(report.kpis.avgOrderValue)],
      ['Repeat Customer Rate (%)', String(report.smartMetrics.repeatRate)],
      ['UPI Collected (INR)', String(report.payments.upiAmount)],
      ['Cash Collected (INR)', String(report.payments.cashAmount)],
      [],
      ['Date / Period', 'Billed (INR)', 'Collected (INR)', 'Orders', 'Garments'],
      ...(report.trendSeries || []).map((b: any) => [
        b.label,
        String(b.billed),
        String(b.collected),
        String(b.orders),
        String(b.garments),
      ]),
    ];

    const csvContent =
      '\uFEFF' + rows.map((r) => r.map((cell) => `"${cell}"`).join(',')).join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `VastraDesk-${report.range}-Report-${new Date().toISOString().split('T')[0]}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const renderDeltaBadge = (delta: number | null | undefined) => {
    if (delta === null || delta === undefined) return null;
    const positive = delta >= 0;
    return (
      <span
        className={`inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full text-[11px] font-bold ${
          positive
            ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300'
            : 'bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300'
        }`}
      >
        {positive ? <TrendingUp className="w-3 h-3" /> : <TrendingDown className="w-3 h-3" />}
        {positive ? `+${delta}%` : `${delta}%`}
      </span>
    );
  };

  const trendSeries: any[] = report?.trendSeries || [];
  const maxTrendVal = Math.max(
    1,
    ...trendSeries.map((b) =>
      chartMetric === 'revenue' ? Math.max(b.billed, b.collected) : b.orders,
    ),
  );
  const activeBar =
    hoveredIdx !== null ? trendSeries[hoveredIdx] : trendSeries[trendSeries.length - 1];

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-6">
      {/* Header & Range Controls */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
            Reports &amp; Store Insights
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            {report?.period
              ? `${formatPeriodLabel()} · Compared with previous period`
              : 'Track sales growth, collection efficiency, repeat customers, and top garments.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Range Pills */}
          <div className="inline-flex flex-wrap p-1 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm">
            {(
              [
                { id: 'weekly', label: 'Weekly' },
                { id: 'monthly', label: 'Monthly' },
                { id: 'quarterly', label: 'Quarterly' },
                { id: 'yearly', label: 'Yearly' },
                { id: 'custom', label: 'Custom' },
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setRange(item.id)}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold transition ${
                  range === item.id
                    ? 'bg-indigo-600 text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => loadReport(range)}
            disabled={loading}
            className="p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-50"
            title="Refresh report"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin text-indigo-600' : ''}`} />
          </button>

          {/* Multi-Format Download Dropdown */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setExportMenuOpen((v) => !v)}
              disabled={!report || loading}
              className="px-4 py-2.5 rounded-xl bg-slate-900 dark:bg-indigo-600 hover:bg-slate-800 dark:hover:bg-indigo-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 shadow-sm disabled:opacity-50"
            >
              <Download className="w-3.5 h-3.5" />
              Download Report
              <ChevronDown className="w-3.5 h-3.5" />
            </button>

            {exportMenuOpen && (
              <div
                onMouseLeave={() => setExportMenuOpen(false)}
                className="absolute right-0 mt-2 w-60 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xl py-1.5 z-50"
              >
                <button
                  type="button"
                  onClick={handleDownloadPdf}
                  className="w-full px-3.5 py-2.5 text-left hover:bg-slate-50 dark:hover:bg-slate-800 flex items-start gap-2.5"
                >
                  <FileText className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                  <div>
                    <p className="text-xs font-bold text-slate-900 dark:text-white">
                      Executive PDF Report
                    </p>
                    <p className="text-[11px] text-slate-500">
                      Formatted print &amp; PDF summary
                    </p>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={handleDownloadExcel}
                  className="w-full px-3.5 py-2.5 text-left hover:bg-slate-50 dark:hover:bg-slate-800 flex items-start gap-2.5"
                >
                  <FileSpreadsheet className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  <div>
                    <p className="text-xs font-bold text-slate-900 dark:text-white">
                      Excel Workbook (.xls)
                    </p>
                    <p className="text-[11px] text-slate-500">
                      Styled tables for Excel &amp; Sheets
                    </p>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={handleExportCsv}
                  className="w-full px-3.5 py-2.5 text-left hover:bg-slate-50 dark:hover:bg-slate-800 flex items-start gap-2.5"
                >
                  <Download className="w-4 h-4 text-indigo-600 shrink-0 mt-0.5" />
                  <div>
                    <p className="text-xs font-bold text-slate-900 dark:text-white">
                      Accounting CSV (.csv)
                    </p>
                    <p className="text-[11px] text-slate-500">
                      Raw data for Tally / bookkeeping
                    </p>
                  </div>
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Custom Date Range Picker Bar */}
      {range === 'custom' && (
        <form
          onSubmit={handleApplyCustom}
          className="bg-white dark:bg-slate-900 border border-indigo-200 dark:border-indigo-900/60 rounded-2xl p-4 flex flex-wrap items-end gap-3 shadow-sm"
        >
          <div>
            <label className="block text-[11px] font-semibold text-slate-500 mb-1">From Date</label>
            <input
              type="date"
              required
              value={customStart}
              onChange={(e) => setCustomStart(e.target.value)}
              className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-semibold"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-500 mb-1">To Date</label>
            <input
              type="date"
              required
              value={customEnd}
              onChange={(e) => setCustomEnd(e.target.value)}
              className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-semibold"
            />
          </div>
          <button
            type="submit"
            disabled={loading}
            className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold inline-flex items-center gap-1.5"
          >
            {loading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            Apply Custom Range
          </button>
        </form>
      )}

      {error && (
        <div className="p-4 rounded-2xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 text-rose-700 text-xs font-semibold">
          {error}
        </div>
      )}

      {loading && !report ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((n) => (
            <div
              key={n}
              className="h-32 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 animate-pulse"
            />
          ))}
        </div>
      ) : (
        report && (
          <>
            {/* 1. Executive KPI Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-3xl p-5 shadow-sm space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-500">Total Billed Sales</span>
                  <div className="w-8 h-8 rounded-xl bg-indigo-50 dark:bg-indigo-950/70 text-indigo-600 flex items-center justify-center">
                    <IndianRupee className="w-4 h-4" />
                  </div>
                </div>
                <div className="flex items-baseline justify-between gap-2">
                  <p className="text-2xl font-extrabold text-slate-900 dark:text-white">
                    ₹{Number(report.kpis.grossBilled).toLocaleString('en-IN')}
                  </p>
                  {renderDeltaBadge(report.kpis.grossBilledDelta)}
                </div>
                <p className="text-[11px] text-slate-400">
                  Avg bill size: <strong>₹{report.kpis.avgOrderValue}</strong>{' '}
                  {report.kpis.avgOrderValueDelta !== null
                    ? `(${report.kpis.avgOrderValueDelta >= 0 ? '+' : ''}${report.kpis.avgOrderValueDelta}%)`
                    : ''}
                </p>
              </div>

              <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-3xl p-5 shadow-sm space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-500">Collected Revenue</span>
                  <div className="w-8 h-8 rounded-xl bg-emerald-50 dark:bg-emerald-950/70 text-emerald-600 flex items-center justify-center">
                    <Wallet className="w-4 h-4" />
                  </div>
                </div>
                <div className="flex items-baseline justify-between gap-2">
                  <p className="text-2xl font-extrabold text-emerald-600 dark:text-emerald-400">
                    ₹{Number(report.kpis.collectedRevenue).toLocaleString('en-IN')}
                  </p>
                  {renderDeltaBadge(report.kpis.collectedRevenueDelta)}
                </div>
                <p className="text-[11px] text-slate-400">
                  Collection rate: <strong>{report.kpis.collectionRate}%</strong> of billed
                </p>
              </div>

              <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-3xl p-5 shadow-sm space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-500">Pending Balance</span>
                  <div className="w-8 h-8 rounded-xl bg-amber-50 dark:bg-amber-950/70 text-amber-600 flex items-center justify-center">
                    <Clock className="w-4 h-4" />
                  </div>
                </div>
                <div className="flex items-baseline justify-between gap-2">
                  <p className="text-2xl font-extrabold text-amber-600 dark:text-amber-400">
                    ₹{Number(report.kpis.pendingBalance).toLocaleString('en-IN')}
                  </p>
                  <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300">
                    {report.kpis.unpaidOrdersCount} due
                  </span>
                </div>
                <p className="text-[11px] text-slate-400">
                  Payable at counter or via customer UPI link
                </p>
              </div>

              <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-3xl p-5 shadow-sm space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-500">Orders &amp; Garments</span>
                  <div className="w-8 h-8 rounded-xl bg-violet-50 dark:bg-violet-950/70 text-violet-600 flex items-center justify-center">
                    <ShoppingBag className="w-4 h-4" />
                  </div>
                </div>
                <div className="flex items-baseline justify-between gap-2">
                  <p className="text-2xl font-extrabold text-slate-900 dark:text-white">
                    {report.kpis.orderCount}{' '}
                    <span className="text-sm font-semibold text-slate-400">
                      ({report.kpis.totalGarments} pcs)
                    </span>
                  </p>
                  {renderDeltaBadge(report.kpis.orderCountDelta)}
                </div>
                <p className="text-[11px] text-slate-400">
                  On-time delivery: <strong>{report.operations.onTimeRate}%</strong>
                </p>
              </div>
            </div>

            {/* 2. Interactive Trend Chart + Payment & Fulfillment Split */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              {/* Interactive Trend Chart */}
              <div className="lg:col-span-8 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-3xl p-6 shadow-sm flex flex-col justify-between space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h2 className="text-base font-bold text-slate-900 dark:text-white">
                      Performance Trend
                    </h2>
                    {activeBar ? (
                      <p className="text-xs text-slate-500 mt-0.5">
                        <strong>{activeBar.label}</strong>: Billed{' '}
                        <strong className="text-indigo-600">
                          ₹{activeBar.billed.toLocaleString('en-IN')}
                        </strong>{' '}
                        · Collected{' '}
                        <strong className="text-emerald-600">
                          ₹{activeBar.collected.toLocaleString('en-IN')}
                        </strong>{' '}
                        · {activeBar.orders} orders ({activeBar.garments} pcs)
                      </p>
                    ) : (
                      <p className="text-xs text-slate-500">Hover any bar to inspect numbers</p>
                    )}
                  </div>

                  <div className="inline-flex p-1 rounded-xl bg-slate-100 dark:bg-slate-800 self-start">
                    <button
                      type="button"
                      onClick={() => setChartMetric('revenue')}
                      className={`px-3 py-1 rounded-lg text-xs font-semibold transition ${
                        chartMetric === 'revenue'
                          ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-sm'
                          : 'text-slate-500'
                      }`}
                    >
                      Revenue (₹)
                    </button>
                    <button
                      type="button"
                      onClick={() => setChartMetric('volume')}
                      className={`px-3 py-1 rounded-lg text-xs font-semibold transition ${
                        chartMetric === 'volume'
                          ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-sm'
                          : 'text-slate-500'
                      }`}
                    >
                      Orders
                    </button>
                  </div>
                </div>

                {/* Responsive Bar Chart */}
                <div className="h-56 flex items-end gap-1.5 pt-6 pb-1 px-1 overflow-x-auto">
                  {trendSeries.map((bucket, idx) => {
                    const primaryVal =
                      chartMetric === 'revenue' ? bucket.billed : bucket.orders;
                    const secondaryVal =
                      chartMetric === 'revenue' ? bucket.collected : 0;
                    const heightPct = Math.max(4, Math.round((primaryVal / maxTrendVal) * 100));
                    const collectedPct =
                      chartMetric === 'revenue'
                        ? Math.max(0, Math.round((secondaryVal / maxTrendVal) * 100))
                        : 0;
                    const isHovered = hoveredIdx === idx;

                    return (
                      <div
                        key={bucket.key}
                        onMouseEnter={() => setHoveredIdx(idx)}
                        className="flex-1 min-w-[18px] h-full flex flex-col items-center justify-end group cursor-pointer"
                      >
                        <div className="w-full max-w-[32px] h-44 flex items-end justify-center relative">
                          <div
                            style={{ height: `${heightPct}%` }}
                            className={`w-full rounded-t-lg transition-all relative overflow-hidden ${
                              isHovered
                                ? 'bg-indigo-500 ring-2 ring-indigo-400/40'
                                : 'bg-indigo-200 dark:bg-indigo-900/60 group-hover:bg-indigo-400'
                            }`}
                          >
                            {chartMetric === 'revenue' && collectedPct > 0 && (
                              <div
                                style={{
                                  height: `${Math.min(
                                    100,
                                    Math.round((collectedPct / heightPct) * 100),
                                  )}%`,
                                }}
                                className="w-full bg-indigo-600 dark:bg-indigo-500 absolute bottom-0 left-0 rounded-t-sm"
                              />
                            )}
                          </div>
                        </div>

                        <span className="text-[10px] text-slate-400 mt-2 truncate max-w-[42px]">
                          {trendSeries.length <= 14 || idx % Math.ceil(trendSeries.length / 10) === 0
                            ? bucket.label
                            : ''}
                        </span>
                      </div>
                    );
                  })}
                </div>

                {chartMetric === 'revenue' && (
                  <div className="flex items-center gap-4 text-[11px] text-slate-500 pt-1 border-t border-slate-100 dark:border-slate-800">
                    <span className="inline-flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-sm bg-indigo-600" />
                      Collected Cash &amp; UPI
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-sm bg-indigo-200 dark:bg-indigo-900" />
                      Total Billed (incl. balance due)
                    </span>
                  </div>
                )}
              </div>

              {/* Payment Split & Live Store Operations */}
              <div className="lg:col-span-4 space-y-6">
                <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-3xl p-5 shadow-sm space-y-3.5">
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                    Payment Collection Mix
                  </h3>

                  <div className="h-3 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden flex">
                    <div
                      style={{ width: `${report.payments.upiSharePct}%` }}
                      className="bg-indigo-600 h-full transition-all"
                    />
                    <div
                      style={{ width: `${100 - report.payments.upiSharePct}%` }}
                      className="bg-emerald-500 h-full transition-all"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-3 text-xs">
                    <div className="p-3 rounded-2xl bg-indigo-50/60 dark:bg-indigo-950/40">
                      <p className="text-slate-500 font-medium">UPI Digital</p>
                      <p className="text-base font-extrabold text-indigo-700 dark:text-indigo-300 mt-0.5">
                        ₹{Number(report.payments.upiAmount).toLocaleString('en-IN')}
                      </p>
                      <p className="text-[11px] text-slate-400">
                        {report.payments.upiCount} payments ({report.payments.upiSharePct}%)
                      </p>
                    </div>

                    <div className="p-3 rounded-2xl bg-emerald-50/60 dark:bg-emerald-950/40">
                      <p className="text-slate-500 font-medium">Counter Cash</p>
                      <p className="text-base font-extrabold text-emerald-700 dark:text-emerald-300 mt-0.5">
                        ₹{Number(report.payments.cashAmount).toLocaleString('en-IN')}
                      </p>
                      <p className="text-[11px] text-slate-400">
                        {report.payments.cashCount} payments ({100 - report.payments.upiSharePct}%)
                      </p>
                    </div>
                  </div>
                </div>

                <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-3xl p-5 shadow-sm space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                      Live Floor &amp; Rack Status
                    </h3>
                    {onNavigate && (
                      <button
                        type="button"
                        onClick={() => onNavigate('/orders')}
                        className="text-xs font-semibold text-indigo-600 hover:underline"
                      >
                        Open Racks →
                      </button>
                    )}
                  </div>

                  <div className="grid grid-cols-2 gap-2.5 text-xs">
                    <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/60">
                      <p className="text-slate-500">In Process</p>
                      <p className="text-lg font-extrabold text-slate-900 dark:text-white">
                        {report.operations.liveInProcess}
                      </p>
                    </div>
                    <div className="p-3 rounded-2xl bg-amber-50/70 dark:bg-amber-950/40">
                      <p className="text-amber-700 dark:text-amber-300">Ready on Rack</p>
                      <p className="text-lg font-extrabold text-amber-700 dark:text-amber-300">
                        {report.operations.liveReadyCount}
                      </p>
                    </div>
                    <div className="p-3 rounded-2xl bg-emerald-50/70 dark:bg-emerald-950/40">
                      <p className="text-emerald-700 dark:text-emerald-300">Delivered (Period)</p>
                      <p className="text-lg font-extrabold text-emerald-700 dark:text-emerald-300">
                        {report.operations.deliveredInPeriod}
                      </p>
                    </div>
                    <div className="p-3 rounded-2xl bg-rose-50/70 dark:bg-rose-950/40">
                      <p className="text-rose-700 dark:text-rose-300">3+ Days on Rack</p>
                      <p className="text-lg font-extrabold text-rose-700 dark:text-rose-300">
                        {report.operations.agingReadyCount}
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* 3. Smart Growth Recommendations */}
            {report.insights && report.insights.length > 0 && (
              <div className="bg-gradient-to-r from-indigo-50/80 via-white to-violet-50/80 dark:from-indigo-950/30 dark:via-slate-900 dark:to-violet-950/30 border border-indigo-100 dark:border-indigo-900/50 rounded-3xl p-5 sm:p-6 space-y-3.5">
                <div className="flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-indigo-600" />
                  <h2 className="text-sm font-extrabold text-slate-900 dark:text-white">
                    Smart Business Growth Insights
                  </h2>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {report.insights.map((ins: any, i: number) => (
                    <div
                      key={i}
                      className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 flex items-start gap-3"
                    >
                      {ins.type === 'warning' ? (
                        <AlertTriangle className="w-5 h-5 text-amber-500 shrink-0 mt-0.5" />
                      ) : ins.type === 'positive' ? (
                        <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                      ) : (
                        <TrendingUp className="w-5 h-5 text-indigo-600 shrink-0 mt-0.5" />
                      )}
                      <div>
                        <p className="text-xs font-bold text-slate-900 dark:text-white">
                          {ins.title}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
                          {ins.detail}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* 4. Smart Metrics Grid: Top Garments, Customer Loyalty & Peak Operations */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-3xl p-5 shadow-sm space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                    <Award className="w-4 h-4 text-indigo-600" />
                    Top Performing Garments
                  </h3>
                </div>

                {report.smartMetrics.topGarments.length === 0 ? (
                  <p className="text-xs text-slate-400 py-6 text-center">
                    No garment orders in this date range.
                  </p>
                ) : (
                  <div className="space-y-3">
                    {report.smartMetrics.topGarments.map((g: any) => {
                      const share =
                        report.kpis.grossBilled > 0
                          ? Math.round((g.revenue / report.kpis.grossBilled) * 100)
                          : 0;
                      return (
                        <div key={g.serviceId} className="space-y-1">
                          <div className="flex items-center justify-between text-xs">
                            <div>
                              <span className="font-bold text-slate-900 dark:text-white">
                                {g.itemName}
                              </span>
                              <span className="text-slate-400 ml-1.5">({g.serviceType})</span>
                            </div>
                            <span className="font-extrabold text-slate-900 dark:text-white">
                              ₹{g.revenue.toLocaleString('en-IN')}
                            </span>
                          </div>
                          <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                            <div
                              style={{ width: `${Math.max(6, share)}%` }}
                              className="h-full bg-indigo-600 rounded-full"
                            />
                          </div>
                          <p className="text-[11px] text-slate-400">
                            {g.pieces} pcs · {share}% of revenue
                          </p>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-3xl p-5 shadow-sm space-y-4">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                  <Users className="w-4 h-4 text-emerald-600" />
                  Customer Retention &amp; VIPs
                </h3>

                <div className="grid grid-cols-3 gap-2 text-center">
                  <div className="p-2.5 rounded-2xl bg-slate-50 dark:bg-slate-800/70">
                    <p className="text-[11px] text-slate-500">Active</p>
                    <p className="text-base font-extrabold text-slate-900 dark:text-white">
                      {report.smartMetrics.uniqueCustomers}
                    </p>
                  </div>
                  <div className="p-2.5 rounded-2xl bg-emerald-50/70 dark:bg-emerald-950/40">
                    <p className="text-[11px] text-emerald-700 dark:text-emerald-300">Repeat</p>
                    <p className="text-base font-extrabold text-emerald-700 dark:text-emerald-300">
                      {report.smartMetrics.repeatCustomers} ({report.smartMetrics.repeatRate}%)
                    </p>
                  </div>
                  <div className="p-2.5 rounded-2xl bg-indigo-50/70 dark:bg-indigo-950/40">
                    <p className="text-[11px] text-indigo-700 dark:text-indigo-300">New</p>
                    <p className="text-base font-extrabold text-indigo-700 dark:text-indigo-300">
                      {report.smartMetrics.newCustomers}
                    </p>
                  </div>
                </div>

                <div className="space-y-2 pt-1">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    Top Customers by Spend
                  </p>
                  {report.smartMetrics.topCustomers.length === 0 ? (
                    <p className="text-xs text-slate-400 py-3">No customer visits recorded yet.</p>
                  ) : (
                    report.smartMetrics.topCustomers.map((c: any) => (
                      <div
                        key={c.id}
                        className="flex items-center justify-between text-xs py-1.5 border-b border-slate-100 dark:border-slate-800 last:border-0"
                      >
                        <div>
                          <p className="font-bold text-slate-900 dark:text-white">{c.name}</p>
                          <p className="text-[11px] text-slate-400">
                            {c.orders} order{c.orders > 1 ? 's' : ''} · {c.garments} pcs
                          </p>
                        </div>
                        <span className="font-extrabold text-slate-900 dark:text-white">
                          ₹{c.spend.toLocaleString('en-IN')}
                        </span>
                      </div>
                    ))
                  )}
                </div>
              </div>

              <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-3xl p-5 shadow-sm space-y-4">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                  <Calendar className="w-4 h-4 text-violet-600" />
                  Peak Demand &amp; Automation
                </h3>

                <div className="space-y-2.5 text-xs">
                  <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/70 flex items-center justify-between">
                    <span className="text-slate-500">Busiest Drop-Off Day</span>
                    <span className="font-extrabold text-slate-900 dark:text-white">
                      {report.smartMetrics.peakDay}{' '}
                      {report.smartMetrics.peakDayOrders > 0
                        ? `(${report.smartMetrics.peakDayOrders})`
                        : ''}
                    </span>
                  </div>

                  <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/70 flex items-center justify-between">
                    <span className="text-slate-500">Peak Counter Hours</span>
                    <span className="font-extrabold text-slate-900 dark:text-white">
                      {report.smartMetrics.peakTimeSlot}
                    </span>
                  </div>

                  <div className="p-3 rounded-2xl bg-amber-50/70 dark:bg-amber-950/40 flex items-center justify-between">
                    <span className="text-amber-800 dark:text-amber-300 inline-flex items-center gap-1 font-medium">
                      <Zap className="w-3.5 h-3.5" />
                      Express (1.5×) Orders
                    </span>
                    <span className="font-extrabold text-amber-800 dark:text-amber-300">
                      {report.smartMetrics.expressOrdersCount} (₹
                      {Number(report.smartMetrics.expressRevenue).toLocaleString('en-IN')})
                    </span>
                  </div>

                  <div className="p-3 rounded-2xl bg-emerald-50/70 dark:bg-emerald-950/40 space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="text-emerald-800 dark:text-emerald-300 inline-flex items-center gap-1 font-medium">
                        <MessageCircle className="w-3.5 h-3.5" />
                        WhatsApp Monthly Quota
                      </span>
                      <span className="font-extrabold text-emerald-800 dark:text-emerald-300">
                        {report.smartMetrics.waSentThisMonth} / {report.smartMetrics.waQuotaMonthly}
                      </span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-emerald-200/70 dark:bg-emerald-900 overflow-hidden">
                      <div
                        style={{
                          width: `${Math.min(
                            100,
                            Math.round(
                              (report.smartMetrics.waSentThisMonth /
                                Math.max(1, report.smartMetrics.waQuotaMonthly)) *
                                100,
                            ),
                          )}%`,
                        }}
                        className="h-full bg-emerald-600 rounded-full"
                      />
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </>
        )
      )}
    </div>
  );
};