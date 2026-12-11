export interface ExportOrderRow {
  orderNumber: string;
  createdAt?: string;
  customerName: string;
  customerPhone: string;
  status: string;
  rackLocation: string;
  garmentCount: number;
  expressFee: number;
  gstAmount: number;
  totalAmount: number;
  paidAmount: number;
  balanceDue: number;
  paymentMode: string;
}

export interface ExportSummaryData {
  storeName: string;
  storeCode?: string;
  periodLabel: string;
  generatedAt: string;
  grossRevenue: number;
  collectedAmount: number;
  cashCollected: number;
  upiCollected: number;
  pendingBalance: number;
  activeOrdersCount: number;
  inProcessCount: number;
  readyCount: number;
  deliveredCount: number;
  cancelledCount: number;
  totalGarments: number;
  avgOrderValue: number;
  collectionRate: number;
  uniqueCustomers: number;
  repeatCustomers: number;
}

function sanitizeCell(val: unknown): string {
  const str = val === null || val === undefined ? '' : String(val);
  if (/^[=+\-@\t\r]/.test(str)) {
    return `'${str}`;
  }
  return str;
}

function csvEscape(val: unknown): string {
  const safe = sanitizeCell(val);
  if (/[",\n\r]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

function htmlEscape(val: unknown): string {
  return sanitizeCell(val)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function fileSlug(storeName: string, periodLabel: string): string {
  const cleanStore = (storeName || 'vastradesk-store')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  const cleanPeriod = (periodLabel || 'report')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  const dateStamp = new Date().toISOString().slice(0, 10);
  return `${cleanStore}-${cleanPeriod}-${dateStamp}`;
}

export function exportReportCsv(
  summary: ExportSummaryData,
  rows: ExportOrderRow[],
) {
  const lines: string[] = [
    ['Store', summary.storeName, 'Store Code', summary.storeCode || ''].map(csvEscape).join(','),
    ['Period', summary.periodLabel, 'Generated At', summary.generatedAt].map(csvEscape).join(','),
    ['Gross Order Value (INR)', summary.grossRevenue, 'Collected Payments (INR)', summary.collectedAmount].map(csvEscape).join(','),
    ['Cash Collected (INR)', summary.cashCollected, 'UPI Collected (INR)', summary.upiCollected].map(csvEscape).join(','),
    ['Pending Dues (INR)', summary.pendingBalance, 'Collection Rate (%)', summary.collectionRate].map(csvEscape).join(','),
    ['Active Orders', summary.activeOrdersCount, 'Delivered Orders', summary.deliveredCount].map(csvEscape).join(','),
    ['Cancelled Orders', summary.cancelledCount, 'Total Garments', summary.totalGarments].map(csvEscape).join(','),
    ['Unique Customers', summary.uniqueCustomers, 'Repeat Customers', summary.repeatCustomers].map(csvEscape).join(','),
    '',
    [
      'Order Number',
      'Created Date',
      'Customer Name',
      'Customer Phone',
      'Status',
      'Rack',
      'Garments',
      'Express Fee (INR)',
      'GST (INR)',
      'Total (INR)',
      'Paid (INR)',
      'Balance Due (INR)',
      'Payment Mode',
    ]
      .map(csvEscape)
      .join(','),
  ];

  for (const r of rows) {
    lines.push(
      [
        r.orderNumber,
        r.createdAt || '',
        r.customerName,
        r.customerPhone,
        r.status,
        r.rackLocation,
        r.garmentCount,
        r.expressFee,
        r.gstAmount,
        r.totalAmount,
        r.paidAmount,
        r.balanceDue,
        r.paymentMode,
      ]
        .map(csvEscape)
        .join(','),
    );
  }

  const blob = new Blob([`\uFEFF${lines.join('\r\n')}`], {
    type: 'text/csv;charset=utf-8;',
  });
  triggerDownload(blob, `${fileSlug(summary.storeName, summary.periodLabel)}.csv`);
}

export function exportReportExcel(
  summary: ExportSummaryData,
  rows: ExportOrderRow[],
) {
  const orderTableRows = rows
    .map(
      (r) => `
      <tr>
        <td>${htmlEscape(r.orderNumber)}</td>
        <td>${htmlEscape(r.createdAt || '')}</td>
        <td>${htmlEscape(r.customerName)}</td>
        <td>${htmlEscape(r.customerPhone)}</td>
        <td>${htmlEscape(r.status)}</td>
        <td>${htmlEscape(r.rackLocation)}</td>
        <td style="text-align:right;">${r.garmentCount}</td>
        <td style="text-align:right;">${r.expressFee}</td>
        <td style="text-align:right;">${r.gstAmount}</td>
        <td style="text-align:right;">${r.totalAmount}</td>
        <td style="text-align:right;">${r.paidAmount}</td>
        <td style="text-align:right;">${r.balanceDue}</td>
        <td>${htmlEscape(r.paymentMode)}</td>
      </tr>`,
    )
    .join('');

  const html = `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <style>
    body { font-family: Arial, sans-serif; color: #0f172a; }
    h2 { margin-bottom: 4px; }
    p.meta { color: #64748b; font-size: 12px; margin-top: 0; }
    table { border-collapse: collapse; width: 100%; margin-top: 14px; font-size: 12px; }
    th, td { border: 1px solid #cbd5e1; padding: 6px 8px; }
    th { background: #f1f5f9; font-weight: bold; text-align: left; }
    .num { text-align: right; font-weight: bold; }
  </style>
</head>
<body>
  <h2>${htmlEscape(summary.storeName)} — Executive Performance Report</h2>
  <p class="meta">Period: ${htmlEscape(summary.periodLabel)} | Generated: ${htmlEscape(summary.generatedAt)}</p>

  <table>
    <thead>
      <tr>
        <th>Executive Metric</th>
        <th>Value</th>
        <th>Executive Metric</th>
        <th>Value</th>
      </tr>
    </thead>
    <tbody>
      <tr>
        <td>Gross Order Value (INR)</td>
        <td class="num">${summary.grossRevenue}</td>
        <td>Collected Payments (INR)</td>
        <td class="num">${summary.collectedAmount}</td>
      </tr>
      <tr>
        <td>Cash Collected (INR)</td>
        <td class="num">${summary.cashCollected}</td>
        <td>UPI Collected (INR)</td>
        <td class="num">${summary.upiCollected}</td>
      </tr>
      <tr>
        <td>Pending Dues (INR)</td>
        <td class="num">${summary.pendingBalance}</td>
        <td>Collection Rate (%)</td>
        <td class="num">${summary.collectionRate}%</td>
      </tr>
      <tr>
        <td>Active Orders</td>
        <td class="num">${summary.activeOrdersCount}</td>
        <td>Delivered Orders</td>
        <td class="num">${summary.deliveredCount}</td>
      </tr>
      <tr>
        <td>In Process / Ready on Rack</td>
        <td class="num">${summary.inProcessCount} / ${summary.readyCount}</td>
        <td>Cancelled Orders</td>
        <td class="num">${summary.cancelledCount}</td>
      </tr>
      <tr>
        <td>Total Garments Billed</td>
        <td class="num">${summary.totalGarments}</td>
        <td>Average Order Value (INR)</td>
        <td class="num">${summary.avgOrderValue}</td>
      </tr>
      <tr>
        <td>Unique Customers</td>
        <td class="num">${summary.uniqueCustomers}</td>
        <td>Repeat Customers</td>
        <td class="num">${summary.repeatCustomers}</td>
      </tr>
    </tbody>
  </table>

  <table>
    <thead>
      <tr>
        <th>Order #</th>
        <th>Date</th>
        <th>Customer</th>
        <th>Phone</th>
        <th>Status</th>
        <th>Rack</th>
        <th>Garments</th>
        <th>Express Fee</th>
        <th>GST</th>
        <th>Total</th>
        <th>Paid</th>
        <th>Balance Due</th>
        <th>Mode</th>
      </tr>
    </thead>
    <tbody>
      ${orderTableRows}
    </tbody>
  </table>
</body>
</html>`;

  const blob = new Blob([html], {
    type: 'application/vnd.ms-excel;charset=utf-8;',
  });
  triggerDownload(blob, `${fileSlug(summary.storeName, summary.periodLabel)}.xls`);
}

export function exportReportPdfPrint() {
  window.print();
}