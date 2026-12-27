import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Clock,
  ExternalLink,
  MapPin,
  MessageCircle,
  Loader2,
  Printer,
  Truck,
  Zap,
} from 'lucide-react';
import { apiFetch } from '../lib/apiClient';
import { OrderStepper } from '../components/OrderStepper';
import { UpiQrCode } from '../components/UpiQrCode';
import { GarmentIcon } from '../components/GarmentIcon';
import { getPlanTierVisual } from '../lib/planTierTheme';
import { LanguageSwitch, pickLabel, useLanguage } from '../lib/useLanguage';
import { tr } from '../lib/i18n';

interface PublicTrackPageProps {
  token?: string;
  onNavigate?: (path: string) => void;
}

function extractItemCustomNote(rawNotes?: string | null): string {
  const clean = String(rawNotes || '').trim();
  if (!clean) return '';
  if (clean.includes('—')) {
    return clean.split('—').slice(1).join('—').trim();
  }
  if (!clean.includes('·')) {
    return clean;
  }
  return '';
}

function isKgOrderItem(order: any, item: any): boolean {
  const orderMode = String(
    order?.billingType || order?.billingMode || order?.pricingMode || order?.unit || '',
  ).toUpperCase();
  const itemUnit = String(
    item?.unit || item?.billingUnit || item?.service?.unit || item?.service?.billingUnit || '',
  ).toUpperCase();
  const rawNote = String(item?.itemNotes || order?.notes || '');

  return (
    orderMode === 'KG' ||
    orderMode === 'WEIGHT' ||
    itemUnit === 'KG' ||
    itemUnit === 'WEIGHT' ||
    /\b\d+(?:\.\d+)?\s*kg\b/i.test(rawNote)
  );
}

export const PublicTrackPage: React.FC<PublicTrackPageProps> = ({ token, onNavigate }) => {
  const { lang, setLang } = useLanguage();
  const rawTrackSegment =
    token ||
    window.location.pathname
      .replace(/^\/track\/+/, '')
      .split('/')
      .filter(Boolean)
      .pop() ||
    '';
  const resolvedToken = (() => {
    let decoded = rawTrackSegment;
    try {
      decoded = decodeURIComponent(rawTrackSegment);
    } catch {
      decoded = rawTrackSegment;
    }
    return decoded.replace(/^(?:\{\{\d+\}\})+/g, '').trim();
  })();

  const [data, setData] = useState<any | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isStaffLoggedIn, setIsStaffLoggedIn] = useState(false);

  useEffect(() => {
    apiFetch('/api/v1/auth/me', { suppress401Log: true })
      .then((res) => setIsStaffLoggedIn(Boolean(res?.user)))
      .catch(() => setIsStaffLoggedIn(false));
  }, []);

  useEffect(() => {
    if (!resolvedToken) return;
    setLoading(true);
    setError(null);
    apiFetch(`/api/v1/public/track/${encodeURIComponent(resolvedToken)}`, {
      suppress401Log: true,
      bypassCache: true,
    })
      .then((res) => setData(res))
      .catch((err: any) => setError(err?.message || 'Order details not found.'))
      .finally(() => setLoading(false));
  }, [resolvedToken]);

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex flex-col items-center justify-center gap-3 p-4">
        <Loader2 className="w-7 h-7 animate-spin text-indigo-600" />
        <p className="text-xs font-medium text-slate-500">Loading order details...</p>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex items-center justify-center p-4">
        <div className="max-w-md w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-8 text-center space-y-4">
          <div className="w-11 h-11 rounded-2xl bg-indigo-50 text-indigo-600 flex items-center justify-center mx-auto">
            <Truck className="w-5 h-5" />
          </div>
          <div className="space-y-1.5">
            <p className="text-base font-bold text-slate-900 dark:text-white">
              Order Details Not Found
            </p>
            <p className="text-xs text-slate-500 leading-relaxed">{error}</p>
            {resolvedToken && (
              <p className="text-[11px] font-mono text-slate-400 break-all pt-1">
                Token: {resolvedToken}
              </p>
            )}
          </div>
          <a
            href="/pickup"
            onClick={(e) => {
              if (onNavigate) {
                e.preventDefault();
                onNavigate('/pickup');
              }
            }}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#4F46E5] hover:bg-[#4338CA] text-white text-xs font-bold transition"
          >
            <Truck className="w-3.5 h-3.5" />
            <span>Track Doorstep Pickup by Mobile</span>
          </a>
        </div>
      </div>
    );
  }

  const { order, customer, tenant, items, pickupInquiry, deliveryTasks } = data;
  const safeItems = Array.isArray(items) ? items : [];
  const safeTasks: any[] = Array.isArray(deliveryTasks) ? deliveryTasks : [];
  const pickupTask = safeTasks.find((t) => t.type === 'PICKUP') || null;
  const dropTask = safeTasks.find((t) => t.type === 'DROP') || null;
  const isDoorstepOrder = Boolean(
    pickupInquiry || safeTasks.length > 0 || String(order.orderNumber || '').startsWith('PK-'),
  );
  const isAwaitingWeighing = isDoorstepOrder && safeItems.length === 0 && Number(order.totalAmount || 0) === 0;
  const itemsSubtotal = safeItems.reduce((sum: number, item: any) => {
    const qty = Number(item.quantity || 1);
    const unit = Number(item.unitPrice || 0);
    const lineVal =
      Number(item.lineTotal || 0) > 0 ? Number(item.lineTotal) : qty * unit;
    return sum + (Number.isNaN(lineVal) ? 0 : lineVal);
  }, 0);

  const dueAmount = Math.max(0, Number(order.totalAmount || 0) - Number(order.paidAmount || 0));
  const rawExpressFee = Number(order.expressFee || 0);
  const gstAmount = Number(order.gstAmount || 0);
  const computedGap = Math.max(
    0,
    Number((Number(order.totalAmount || 0) - itemsSubtotal - gstAmount).toFixed(2)),
  );
  const expressFee =
    rawExpressFee > 0
      ? rawExpressFee
      : Boolean(order.expressDelivery)
        ? computedGap
        : 0;
  const isExpressOrder = Boolean(order.expressDelivery) || expressFee > 0;
  const paymentModeLabel = order.paymentMode ? String(order.paymentMode).toUpperCase() : '';

  const photoMap = new Map<string, { url: string; note?: string }>();
  if (Array.isArray(order.garmentPhotos)) {
    for (const p of order.garmentPhotos) {
      const url = String(p?.url || '').trim();
      if (url && !photoMap.has(url)) {
        photoMap.set(url, { url, note: p?.note });
      }
    }
  }
  for (const item of safeItems) {
    const url = String(item?.damagePhotoUrl || '').trim();
    if (url && !photoMap.has(url)) {
      const note = extractItemCustomNote(item?.itemNotes);
      photoMap.set(url, { url, note: note || undefined });
    }
  }
  const photos = Array.from(photoMap.values());

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 py-4 sm:py-6 px-3 sm:px-4">
      <div className="max-w-xl mx-auto space-y-3.5 sm:space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 print:hidden">
          {isStaffLoggedIn ? (
            <a
              href="/orders"
              onClick={(e) => {
                if (onNavigate) {
                  e.preventDefault();
                  onNavigate('/orders');
                }
              }}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-indigo-600"
            >
              <ArrowLeft className="w-4 h-4" />
              {tr('Back to Store Dashboard', lang)}
            </a>
          ) : (
            <span className="text-xs font-medium text-slate-400">
              {tr('Official Digital Receipt', lang)}
            </span>
          )}

          <div className="flex items-center gap-2">
            <LanguageSwitch lang={lang} onChange={setLang} compact />
            <button
              type="button"
              onClick={() => window.print()}
              className="px-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 shadow-sm"
            >
              <Printer className="w-3.5 h-3.5" />
              {tr('Print / Save PDF', lang)}
            </button>
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl sm:rounded-3xl p-4 sm:p-7 shadow-sm space-y-5 sm:space-y-6">
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-center gap-3">
              <img
                src="/favicon.svg"
                alt="VastraDesk"
                className="w-11 h-11 rounded-2xl object-contain shrink-0 border border-slate-200/80 dark:border-slate-800 bg-white p-1"
              />
              <div>
                <h1 className="text-lg font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                  <span>{tenant.name}</span>
                  {getPlanTierVisual(tenant.planTier).emoji && (
                    <span
                      title={getPlanTierVisual(tenant.planTier).title}
                      className="text-xl leading-none shrink-0 select-none"
                    >
                      {getPlanTierVisual(tenant.planTier).emoji}
                    </span>
                  )}
                </h1>
                <p className="text-xs text-slate-500">
                  {isAwaitingWeighing
                    ? 'Doorstep Pickup Live Tracking'
                    : tr('Customer Digital Receipt', lang)}
                  {!isAwaitingWeighing && tenant.gstEnabled && tenant.gstin
                    ? ` · GSTIN: ${tenant.gstin}`
                    : ''}
                </p>
              </div>
            </div>

            <div className="text-right tabular-nums space-y-1">
              <div className="flex items-center justify-end gap-1.5">
                {isExpressOrder && (
                  <span className="px-2 py-0.5 rounded-full bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 text-amber-700 dark:text-amber-300 text-[10px] font-bold inline-flex items-center gap-1">
                    <Zap className="w-3 h-3" />
                    {tr('Express Delivery', lang)}
                  </span>
                )}
                <p className="text-base font-semibold text-indigo-600 dark:text-indigo-400">
                  {order.orderNumber}
                </p>
              </div>
              {isAwaitingWeighing ? (
                <p className="text-xs text-slate-500">
                  Pickup Slot:{' '}
                  <strong className="font-medium text-slate-700 dark:text-slate-300">
                    {pickupTask?.slotDate || pickupInquiry?.preferredDate
                      ? new Date(
                          pickupTask?.slotDate || pickupInquiry?.preferredDate,
                        ).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' })
                      : 'Scheduled'}
                    {pickupTask?.slotWindow || pickupInquiry?.slotWindow
                      ? ` · ${pickupTask?.slotWindow || pickupInquiry?.slotWindow}`
                      : ''}
                  </strong>
                </p>
              ) : (
                <p className="text-xs text-slate-500">
                  {tr('Expected Date of Delivery:', lang)}{' '}
                  <strong className="font-medium text-slate-700 dark:text-slate-300">
                    {order.expectedDeliveryAt
                      ? new Date(order.expectedDeliveryAt).toLocaleDateString('en-IN')
                      : '—'}
                  </strong>
                </p>
              )}
            </div>
          </div>

          {!isDoorstepOrder && (
            <div className="p-4 rounded-2xl bg-slate-50/80 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-800">
              <OrderStepper status={order.status} rackLocation={order.rackLocation} />
            </div>
          )}

          {isDoorstepOrder && (
            <div className="p-4 rounded-2xl bg-indigo-50/60 dark:bg-indigo-950/30 border border-indigo-200/70 dark:border-indigo-900 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-indigo-950 dark:text-indigo-200">
                  <Truck className="w-4 h-4 text-indigo-600" />
                  <span>Doorstep Pickup &amp; Drop Live Status</span>
                </span>
                <span className="px-2 py-0.5 rounded-md bg-white dark:bg-slate-900 border border-indigo-200/80 text-[10px] font-bold text-indigo-700 dark:text-indigo-300">
                  {dropTask?.status === 'COMPLETED' || order.status === 'DELIVERED'
                    ? 'Completed & Delivered'
                    : dropTask?.status === 'EN_ROUTE'
                      ? 'Out for Delivery'
                      : dropTask || order.status === 'READY'
                        ? 'Ready for Delivery'
                        : safeItems.length > 0 && Number(order.totalAmount || 0) > 0
                          ? 'Bill Estimated · Processing'
                          : pickupTask?.status === 'COMPLETED'
                            ? 'Laundry Collected'
                            : pickupTask?.status === 'EN_ROUTE'
                              ? 'Partner On The Way'
                              : 'Pickup Approved'}
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-[11px]">
                {[
                  {
                    label: '1. Approved',
                    done: true,
                    active: !pickupTask || pickupTask.status === 'PENDING' || pickupTask.status === 'ASSIGNED',
                  },
                  {
                    label:
                      pickupTask?.status === 'EN_ROUTE'
                        ? '2. Partner On Way'
                        : '2. Laundry Collected',
                    done: pickupTask?.status === 'COMPLETED',
                    active: pickupTask?.status === 'EN_ROUTE',
                  },
                  {
                    label: '3. Bill Estimated',
                    done: safeItems.length > 0 && Number(order.totalAmount || 0) > 0,
                    active:
                      pickupTask?.status === 'COMPLETED' &&
                      (safeItems.length === 0 || Number(order.totalAmount || 0) === 0),
                  },
                  {
                    label: '4. Ready for Delivery',
                    done: order.status === 'READY' || order.status === 'DELIVERED' || Boolean(dropTask),
                    active:
                      order.status === 'IN_PROCESS' &&
                      safeItems.length > 0 &&
                      Number(order.totalAmount || 0) > 0,
                  },
                  {
                    label: '5. Out for Delivery',
                    done: dropTask?.status === 'COMPLETED' || order.status === 'DELIVERED',
                    active: dropTask?.status === 'EN_ROUTE',
                  },
                  {
                    label: '6. Completed',
                    done: dropTask?.status === 'COMPLETED' || order.status === 'DELIVERED',
                    active: false,
                  },
                ].map((stage) => (
                  <div
                    key={stage.label}
                    className={`rounded-xl border px-2.5 py-2 font-semibold flex items-center gap-1.5 ${
                      stage.done
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-800 dark:bg-emerald-950/40 dark:border-emerald-800 dark:text-emerald-300'
                        : stage.active
                          ? 'bg-white border-indigo-300 text-indigo-800 ring-2 ring-indigo-500/15 dark:bg-slate-900 dark:text-indigo-300'
                          : 'bg-white/70 border-slate-200/80 text-slate-400 dark:bg-slate-900/50 dark:border-slate-800'
                    }`}
                  >
                    <span
                      className={`w-2 h-2 rounded-full shrink-0 ${
                        stage.done
                          ? 'bg-emerald-500'
                          : stage.active
                            ? 'bg-indigo-600 animate-pulse'
                            : 'bg-slate-300'
                      }`}
                    />
                    <span className="truncate">{stage.label}</span>
                  </div>
                ))}
              </div>

              {(pickupTask?.addressLine || pickupInquiry?.addressLine) && (
                <p className="text-[11px] text-indigo-900/80 dark:text-indigo-200/80 flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5 shrink-0 text-indigo-600" />
                  <span className="truncate">
                    {pickupTask?.addressLine || pickupInquiry?.addressLine} (
                    {pickupTask?.pincode || pickupInquiry?.pincode})
                  </span>
                </p>
              )}
            </div>
          )}

          <div className="space-y-3">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              {tr('Garments for', lang)} {customer.name}
            </p>

            {safeItems.length === 0 && isDoorstepOrder ? (
              <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-dashed border-slate-200 dark:border-slate-700 text-xs text-slate-600 dark:text-slate-300 flex items-start gap-2.5">
                <Clock className="w-4 h-4 text-indigo-600 shrink-0 mt-0.5" />
                <span>
                  Your itemized garment count and final bill will appear here once our delivery partner collects your laundry and the store inspects &amp; weighs your clothes.
                </span>
              </div>
            ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {safeItems.map((item: any) => {
                const garmentName = (
                  item.service?.itemName ||
                  item.service?.name ||
                  'Garment'
                ).replace(/^\[ARCHIVED\]\s*/, '');
                const displayGarment = pickLabel(garmentName, item.service?.nameTe, lang);
                const displayService = pickLabel(
                  item.service?.serviceType || item.service?.category,
                  item.service?.serviceTypeTe,
                  lang,
                );
                const lineAmount =
                  Number(item.lineTotal || 0) > 0
                    ? Number(item.lineTotal)
                    : Number(item.quantity || 1) * Number(item.unitPrice || 0);
                const customNote = extractItemCustomNote(item.itemNotes);
                const hideGarmentName = isKgOrderItem(order, item);
                return (
                  <div key={item.id} className="py-3 flex items-start justify-between gap-3">
                    <div className="flex items-start gap-3">
                      <GarmentIcon name={garmentName} imageUrl={item.service?.imageUrl} size="sm" />
                      <div className="space-y-1">
                        <p className="text-sm font-medium text-slate-900 dark:text-white tabular-nums">
                          {hideGarmentName ? `${item.quantity}` : `${item.quantity} × ${displayGarment}`}
                        </p>
                        <p className="text-xs text-slate-500 tabular-nums">
                          {displayService} · ₹{item.unitPrice} per item
                        </p>
                        {customNote && (
                          <p className="inline-block px-2 py-0.5 rounded-md bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-[11px] font-medium text-amber-800 dark:text-amber-300">
                            Note: {customNote}
                          </p>
                        )}
                      </div>
                    </div>
                    <p className="text-sm font-semibold text-slate-900 dark:text-white tabular-nums shrink-0">
                      ₹{lineAmount}
                    </p>
                  </div>
                );
              })}
            </div>
            )}
          </div>

          {photos.length > 0 && (
            <div className="space-y-2.5">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Recorded Garment Condition Photos ({photos.length})
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {photos.map((photo, idx) => (
                  <a
                    key={idx}
                    href={photo.url}
                    target="_blank"
                    rel="noreferrer"
                    className="flex items-center gap-3 p-2.5 rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-800/50 hover:border-indigo-300 transition"
                  >
                    <img
                      src={photo.url}
                      alt={photo.note || `Garment photo ${idx + 1}`}
                      className="w-16 h-16 rounded-xl object-cover border border-slate-200 dark:border-slate-700 shrink-0"
                    />
                    <div className="min-w-0 flex-1 space-y-1">
                      <p className="text-xs font-semibold text-slate-800 dark:text-slate-200 truncate">
                        {photo.note || `Garment Photo #${idx + 1}`}
                      </p>
                      <span className="inline-flex items-center gap-1 text-[11px] font-medium text-indigo-600 dark:text-indigo-400">
                        <span>{tr('View Photo', lang)}</span>
                        <ExternalLink className="w-3 h-3" />
                      </span>
                      <p className="text-[10px] text-slate-400 truncate hidden print:block">
                        {photo.url}
                      </p>
                    </div>
                  </a>
                ))}
              </div>
            </div>
          )}

          {!isAwaitingWeighing && (
            <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/70 space-y-2 text-sm tabular-nums">
              {isExpressOrder && (
                <div className="flex justify-between text-slate-600 dark:text-slate-300">
                  <span>{tr('Express Delivery', lang)} Fee</span>
                  <span className="font-medium text-amber-600">+₹{expressFee}</span>
                </div>
              )}
              {gstAmount > 0 && (
                <div className="flex justify-between text-slate-600 dark:text-slate-300">
                  <span>GST</span>
                  <span className="font-medium text-slate-900 dark:text-white">₹{gstAmount}</span>
                </div>
              )}
              <div className="flex justify-between text-slate-600 dark:text-slate-300">
                <span>{tr('Total Bill', lang)}</span>
                <span className="font-semibold text-slate-900 dark:text-white">
                  ₹{order.totalAmount}
                </span>
              </div>
              <div className="flex justify-between text-slate-600 dark:text-slate-300">
                <span>
                  {tr('Advance / Paid', lang)}
                  {paymentModeLabel ? ` (${paymentModeLabel})` : ''}
                </span>
                <span className="font-semibold text-emerald-600">₹{order.paidAmount}</span>
              </div>
              <div className="flex justify-between text-slate-600 dark:text-slate-300">
                <span>{tr('Payment Mode', lang)}</span>
                <span className="font-semibold text-slate-800 dark:text-slate-200">
                  {paymentModeLabel || (Number(order.paidAmount || 0) > 0 ? 'CASH / UPI' : tr('Unpaid (Pay on Pickup)', lang))}
                </span>
              </div>
              <div className="pt-2 border-t border-slate-200 dark:border-slate-700 flex justify-between text-base font-semibold">
                <span className="text-slate-900 dark:text-white">{tr('Balance Due', lang)}</span>
                <span className={dueAmount > 0 ? 'text-amber-600' : 'text-emerald-600'}>
                  ₹{dueAmount}
                </span>
              </div>
            </div>
          )}

          {isAwaitingWeighing ? (
            <div className="p-4 rounded-2xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-200 text-xs font-semibold flex items-center justify-center gap-2 text-center">
              <Clock className="w-4 h-4 shrink-0" />
              <span>Bill pending inspection &amp; weighing · Pay via UPI or Cash once ready</span>
            </div>
          ) : dueAmount > 0 && order.status !== 'CANCELLED' ? (
            <UpiQrCode
              upiId={tenant.upiId}
              payeeName={tenant.name}
              amount={dueAmount}
              orderNumber={order.orderNumber}
            />
          ) : (
            <div className="p-4 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 text-xs font-semibold flex items-center justify-center gap-2">
              <CheckCircle2 className="w-4 h-4" />
              Bill Paid in Full{paymentModeLabel ? ` via ${paymentModeLabel}` : ''} · Thank you for choosing {tenant.name}
            </div>
          )}

          {(tenant.address || tenant.phone) && (
            <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
              {tenant.address && (
                <span className="inline-flex items-center gap-1">
                  <MapPin className="w-3.5 h-3.5" />
                  {tenant.address}
                </span>
              )}
              {tenant.phone && (
                <a
                  href={`https://wa.me/91${String(tenant.phone).replace(/\D/g, '').slice(-10)}?text=${encodeURIComponent(
                    `Hi ${tenant.name}, I have a question about my order ${order.orderNumber}.`,
                  )}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 font-semibold hover:bg-emerald-100 transition print:hidden"
                >
                  <MessageCircle className="w-3.5 h-3.5" />
                  <span>WhatsApp Store</span>
                </a>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};