import fs from 'node:fs';
import { chromium } from 'playwright';

const BASE_URL = process.env.APP_URL || 'http://localhost:5173';
const API_URL = process.env.API_URL || 'http://localhost:3000';

const report = [];

function record(pageName, feature, status, details = '') {
  report.push({ pageName, feature, status, details });
}

async function run() {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();

  const runtimeErrors = [];
  page.on('pageerror', (err) => runtimeErrors.push(`pageerror: ${err.message}`));
  page.on('console', (msg) => {
    if (msg.type() === 'error') runtimeErrors.push(`console.error: ${msg.text()}`);
  });
  page.on('response', async (res) => {
    if (res.url().startsWith(API_URL) && res.status() >= 400) {
      let body = '';
      try {
        body = await res.text();
      } catch {}
      runtimeErrors.push(`HTTP ${res.status()} ${res.request().method()} ${res.url()} -> ${body.slice(0, 180)}`);
    }
  });

  try {
    await page.goto(BASE_URL, { waitUntil: 'networkidle' });

    // 1. Services & Pricing check
    const beforeSvcErr = runtimeErrors.length;
    await page.getByRole('button', { name: /services.*pricing/i }).first().click().catch(() => {});
    await page.waitForTimeout(400);
    const hasPricingHeading = await page.getByText(/services & pricing/i).first().isVisible().catch(() => false);
    record(
      'Services & Pricing',
      'Page loads without runtime/API errors',
      hasPricingHeading && runtimeErrors.length === beforeSvcErr ? 'PASS' : 'FAIL',
      runtimeErrors.slice(beforeSvcErr).join(' | ') || 'Loaded',
    );

    // 2. Counter Billing (POS) check
    const beforePosErr = runtimeErrors.length;
    await page.getByRole('button', { name: /counter billing/i }).first().click().catch(() => {});
    await page.waitForTimeout(400);
    const selectedText = await page.locator('text=/Selected:/i').first().textContent().catch(() => '');
    const nonePreselected = /none/i.test(selectedText || '');
    record(
      'Counter Billing',
      'No garment pre-selected on initial load',
      nonePreselected && runtimeErrors.length === beforePosErr ? 'PASS' : 'FAIL',
      `Header: "${(selectedText || '').trim()}" | ${runtimeErrors.slice(beforePosErr).join(' | ')}`,
    );

    // 3. Orders check
    const beforeOrdErr = runtimeErrors.length;
    await page.getByRole('button', { name: /orders/i }).first().click().catch(() => {});
    await page.waitForTimeout(400);
    const hasOrdersHeading = await page.getByText(/orders/i).first().isVisible().catch(() => false);
    record(
      'Orders',
      'Orders view renders cleanly',
      hasOrdersHeading && runtimeErrors.length === beforeOrdErr ? 'PASS' : 'FAIL',
      runtimeErrors.slice(beforeOrdErr).join(' | ') || 'Loaded',
    );
  } finally {
    await browser.close();
  }

  const mdLines = [
    '# Cumulative UI & API Audit Report',
    '',
    '| Page | Feature | Status | Details |',
    '| :--- | :--- | :--- | :--- |',
    ...report.map((r) => `| ${r.pageName} | ${r.feature} | **${r.status}** | ${r.details.replace(/\|/g, '\\|')} |`),
    '',
  ];

  fs.writeFileSync('audit-report.json', JSON.stringify(report, null, 2));
  fs.writeFileSync('audit-report.md', mdLines.join('\n'));
  console.log(mdLines.join('\n'));
}

run().catch((e) => {
  console.error(e);
  process.exit(1);
});