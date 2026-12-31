import React, { useCallback, useEffect, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  ExternalLink,
  Loader2,
  MapPin,
  MessageCircle,
  Phone,
  Printer,
  ReceiptText,
  RefreshCw,
  Truck,
  Zap,
} from 'lucide-react';
import { apiFetch } from '../lib/apiClient';
import { OrderStepper } from '../components/OrderStepper';
import {
  DoorstepTrackingTimeline,
  formatShortDate,
  formatSlotWindow,
} from '../components/DoorstepTrackingTimeline';
import { UpiQrCode } from '../components/UpiQrCode';
import { GarmentIcon } from '../components/GarmentIcon';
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
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isStaffLoggedIn, setIsStaffLoggedIn] = useState(false);

  useEffect(() => {
    apiFetch('/api/v1/auth/me', { suppress401Log: true })
      .then((res) => setIsStaffLoggedIn(Boolean(res?.user)))
      .catch(() => setIsStaffLoggedIn(false));
  }, []);

  const loadOrderDetails = useCallback(
    async (silent = false) => {
      if (!resolvedToken) return;
      if (silent) {
        setRefreshing(true);
      } else {
        setLoading(true);
        setError(null);
      }
      try {
        const res = await apiFetch(
          `/api/v1/public/track/${encodeURIComponent(resolvedToken)}`,
          {
            suppress401Log: true,
            bypassCache: true,
          },
        );
        setData(res);
        setError(null);
      } catch (err: any) {
        if (!silent) {
          setError(err?.message || 'Order details not found.');
        }
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [resolvedToken],
  );

  useEffect(() => {
    void loadOrderDetails(false);
  }, [loadOrderDetails]);

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex flex-col items-center justify-center gap-2.5 p-4">
        <Loader2 className="w-6 h-6 animate-spin text-indigo-600" />
        <p className="text-xs text-slate-500">Loading order details...</p>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex items-center justify-center p-4">
        <div className="max-w-sm w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 text-center space-y-3.5 shadow-xs">
          <div className="w-10 h-10 rounded-xl bg-indigo-50 dark:bg-indigo-950/50 text-indigo-600 dark:text-indigo-400 flex items-center justify-center mx-auto">
            <Truck className="w-5 h-5" />
          </div>
          <div className="space-y-1">
            <p className="text-sm font-bold text-slate-900 dark:text-white">
              Order Details Not Found
            </p>
            <p className="text-xs text-slate-500 leading-relaxed">{error}</p>
            {resolvedToken && (
              <p className="text-[11px] font-mono text-slate-400 break-all pt-0.5">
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
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-[#4F46E5] hover:bg-[#4338CA] text-white text-xs font-semibold transition"
          >
            <Truck className="w-3.5 h-3.5" />
            <span>Track Pickup by Mobile</span>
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
  const isAwaitingWeighing =
    isDoorstepOrder && safeItems.length === 0 && Number(order.totalAmount || 0) === 0;

  const orderStatusUpper = String(order.status || '').toUpperCase();
  const isOrderDelivered =
    orderStatusUpper === 'DELIVERED' || String(dropTask?.status || '').toUpperCase() === 'COMPLETED';
  const isOrderCancelled = orderStatusUpper === 'CANCELLED';

  const itemsSubtotal = safeItems.reduce((sum: number, item: any) => {
    const qty = Number(item.quantity || 1);
    const unit = Number(item.unitPrice || 0);
    const lineVal = Number(item.lineTotal || 0) > 0 ? Number(item.lineTotal) : qty * unit;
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
    rawExpressFee > 0 ? rawExpressFee : Boolean(order.expressDelivery) ? computedGap : 0;
  const isExpressOrder = Boolean(order.expressDelivery) || expressFee > 0;
  const paymentModeLabel = order.paymentMode ? String(order.paymentMode).toUpperCase() : '';

  const totalPieceCount = safeItems.reduce((sum: number, item: any) => {
    const qty = Number(item.quantity || 1);
    return sum + (Number.isNaN(qty) ? 1 : qty);
  }, 0);

  const pickupDateText = formatShortDate(pickupTask?.slotDate || pickupInquiry?.preferredDate);
  const pickupSlotCompact = formatSlotWindow(
    pickupTask?.slotWindow || pickupInquiry?.slotWindow,
    true,
  );
  const pickupSlotDisplay = [pickupDateText, pickupSlotCompact].filter(Boolean).join(', ');

  const deliveryDateDisplay =
    isOrderDelivered && (order.deliveredAt || dropTask?.collectedAt)
      ? `Delivered ${formatShortDate(order.deliveredAt || dropTask?.collectedAt)}`
      : order.expectedDeliveryAt
        ? `Due ${formatShortDate(order.expectedDeliveryAt)}`
        : '';

  const doorstepAddress = (
    pickupTask?.addressLine ||
    dropTask?.addressLine ||
    pickupInquiry?.addressLine ||
    ''
  ).trim();
  const doorstepPincode = (
    pickupTask?.pincode ||
    dropTask?.pincode ||
    pickupInquiry?.pincode ||
    ''
  ).trim();
  const doorstepLandmark = (pickupInquiry?.landmark || '').trim();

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

  const cleanStorePhone = tenant.phone ? String(tenant.phone).replace(/\D/g, '').slice(-10) : '';

  const topAccentClass = isOrderCancelled
    ? 'bg-rose-500'
    : isOrderDelivered
      ? 'bg-emerald-500'
      : 'bg-[#4F46E5]';

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 py-3 sm:py-5 px-3 sm:px-4">
      <div className="max-w-lg mx-auto space-y-2.5 sm:space-y-3">
        {/* Compact Top Bar */}
        <div className="flex items-center justify-between gap-2 print:hidden">
          {isStaffLoggedIn ? (
            <a
              href="/orders"
              onClick={(e) => {
                if (onNavigate) {
                  e.preventDefault();
                  onNavigate('/orders');
                }
              }}
              className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-indigo-600 transition"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              {tr('Back to Store Dashboard', lang)}
            </a>
          ) : (
            <span className="text-[11px] font-medium text-slate-400">
              {isDoorstepOrder && isAwaitingWeighing
                ? 'Order Tracking'
                : tr('Official Digital Receipt', lang)}
            </span>
          )}

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => void loadOrderDetails(true)}
              disabled={refreshing}
              title="Refresh status"
              aria-label="Refresh status"
              className="p-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-500 hover:text-indigo-600 transition disabled:opacity-60"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin text-indigo-600' : ''}`} />
            </button>
            <LanguageSwitch lang={lang} onChange={setLang} compact />
            <button
              type="button"
              onClick={() => window.print()}
              className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 transition"
            >
              <Printer className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{tr('Print / Save PDF', lang)}</span>
            </button>
          </div>
        </div>

        {/* Single Clean Minimalist Card */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl shadow-xs overflow-hidden">
          <div className={`h-1 w-full ${topAccentClass}`} />

          <div className="p-4 sm:p-5 space-y-4">
            {/* Compact Store & Order Header */}
            <div className="space-y-2.5">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <img
                    src="/favicon.svg"
                    alt="VastraDesk"
                    className="w-9 h-9 object-contain shrink-0 select-none"
                  />
                  <div className="min-w-0">
                    <h1 className="text-base font-bold text-slate-900 dark:text-white truncate leading-tight">
                      {tenant.name}
                    </h1>
                    <p className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
                      {customer.name}
                      {isAwaitingWeighing && pickupSlotDisplay
                        ? ` · ${pickupSlotDisplay}`
                        : deliveryDateDisplay
                          ? ` · ${deliveryDateDisplay}`
                          : ''}
                      {!isAwaitingWeighing && tenant.gstEnabled && tenant.gstin
                        ? ` · GSTIN ${tenant.gstin}`
                        : ''}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0 tabular-nums">
                  {isExpressOrder && (
                    <span
                      title={tr('Express Delivery', lang)}
                      className="px-1.5 py-0.5 rounded-md bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 text-amber-700 dark:text-amber-300 text-[10px] font-bold inline-flex items-center gap-0.5"
                    >
                      <Zap className="w-2.5 h-2.5" />
                      Express
                    </span>
                  )}
                  <span className="px-2 py-0.5 rounded-lg bg-indigo-50 dark:bg-indigo-950/50 border border-indigo-200/70 dark:border-indigo-800 text-indigo-700 dark:text-indigo-300 text-xs font-bold">
                    {order.orderNumber}
                  </span>
                </div>
              </div>

              {isDoorstepOrder && doorstepAddress && (
                <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-slate-800/50 rounded-lg px-2.5 py-1.5">
                  <MapPin className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
                  <span className="truncate">
                    {doorstepAddress}
                    {doorstepPincode ? `, ${doorstepPincode}` : ''}
                    {doorstepLandmark ? ` · ${doorstepLandmark}` : ''}
                  </span>
                </div>
              )}
            </div>

            {/* Live Progress (Vertical Timeline for Doorstep, Stepper for Walk-in) */}
            <div className="pt-3.5 border-t border-slate-100 dark:border-slate-800">
              {isDoorstepOrder ? (
                <DoorstepTrackingTimeline
                  order={order}
                  storeName={tenant.name}
                  itemCount={totalPieceCount}
                  pickupInquiry={pickupInquiry}
                  pickupTask={pickupTask}
                  dropTask={dropTask}
                />
              ) : (
                <OrderStepper status={order.status} rackLocation={order.rackLocation} />
              )}
            </div>

            {/* Pre-Bill Compact Notice (No Duplicate Banners) */}
            {isAwaitingWeighing && !isOrderCancelled && (
              <div className="flex items-center gap-2.5 px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/70 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-300">
                <ReceiptText className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                <span>
                  Itemized bill &amp; UPI QR will appear here once inspected · Pay via UPI or Cash.
                </span>
              </div>
            )}

            {/* Itemized Garments (shown once billed) */}
            {!isAwaitingWeighing && safeItems.length > 0 && (
              <div className="pt-3.5 border-t border-slate-100 dark:border-slate-800 space-y-2">
                <div className="flex items-center justify-between">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    {tr('Garments for', lang)} {customer.name}
                  </p>
                  <span className="text-[11px] font-medium text-slate-500 tabular-nums">
                    {totalPieceCount} {totalPieceCount === 1 ? tr('item', lang) : tr('items', lang)}
                  </span>
                </div>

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
                      <div key={item.id} className="py-2 flex items-center justify-between gap-3">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <GarmentIcon
                            name={garmentName}
                            imageUrl={item.service?.imageUrl}
                            size="sm"
                          />
                          <div className="min-w-0">
                            <p className="text-xs sm:text-[13px] font-semibold text-slate-900 dark:text-white truncate tabular-nums">
                              {hideGarmentName
                                ? `${item.quantity}`
                                : `${item.quantity} × ${displayGarment}`}
                            </p>
                            <p className="text-[11px] text-slate-500 truncate tabular-nums">
                              {displayService} · ₹{item.unitPrice}
                              {customNote ? ` · ${customNote}` : ''}
                            </p>
                          </div>
                        </div>
                        <p className="text-xs sm:text-[13px] font-semibold text-slate-900 dark:text-white tabular-nums shrink-0">
                          ₹{lineAmount}
                        </p>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Pickup / Condition Proof Photos */}
            {photos.length > 0 && (
              <div className="pt-3.5 border-t border-slate-100 dark:border-slate-800 space-y-2">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  {isDoorstepOrder && isAwaitingWeighing
                    ? `Pickup Proof (${photos.length})`
                    : `Condition Photos (${photos.length})`}
                </p>
                <div className="grid grid-cols-2 gap-2">
                  {photos.map((photo, idx) => (
                    <a
                      key={idx}
                      href={photo.url}
                      target="_blank"
                      rel="noreferrer"
                      className="flex items-center gap-2.5 p-2 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/40 hover:border-indigo-300 transition"
                    >
                      <img
                        src={photo.url}
                        alt={photo.note || `Photo ${idx + 1}`}
                        className="w-11 h-11 rounded-lg object-cover shrink-0"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-medium text-slate-700 dark:text-slate-200 truncate">
                          {photo.note || `Photo #${idx + 1}`}
                        </p>
                        <span className="inline-flex items-center gap-1 text-[11px] text-indigo-600 dark:text-indigo-400">
                          {tr('View Photo', lang)}
                          <ExternalLink className="w-2.5 h-2.5" />
                        </span>
                      </div>
                    </a>
                  ))}
                </div>
              </div>
            )}

            {/* Compact Bill Summary (shown once billed) */}
            {!isAwaitingWeighing && (
              <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 space-y-1.5 text-xs sm:text-[13px] tabular-nums">
                {(isExpressOrder || gstAmount > 0) && itemsSubtotal > 0 && (
                  <div className="flex justify-between text-slate-500 dark:text-slate-400">
                    <span>{tr('Items Subtotal', lang)}</span>
                    <span>₹{itemsSubtotal}</span>
                  </div>
                )}
                {isExpressOrder && (
                  <div className="flex justify-between text-slate-500 dark:text-slate-400">
                    <span>{tr('Express Delivery', lang)}</span>
                    <span className="text-amber-600">+₹{expressFee}</span>
                  </div>
                )}
                {gstAmount > 0 && (
                  <div className="flex justify-between text-slate-500 dark:text-slate-400">
                    <span>GST</span>
                    <span>₹{gstAmount}</span>
                  </div>
                )}
                <div className="flex justify-between text-slate-700 dark:text-slate-200 font-medium">
                  <span>{tr('Total Bill', lang)}</span>
                  <span>₹{order.totalAmount}</span>
                </div>
                {Number(order.paidAmount || 0) > 0 && (
                  <div className="flex justify-between text-emerald-600 font-medium">
                    <span>
                      {tr('Advance / Paid', lang)}
                      {paymentModeLabel ? ` (${paymentModeLabel})` : ''}
                    </span>
                    <span>₹{order.paidAmount}</span>
                  </div>
                )}
                <div className="pt-2 border-t border-slate-200/80 dark:border-slate-700 flex justify-between text-sm font-bold">
                  <span className="text-slate-900 dark:text-white">{tr('Balance Due', lang)}</span>
                  <span className={dueAmount > 0 ? 'text-amber-600' : 'text-emerald-600'}>
                    ₹{dueAmount}
                  </span>
                </div>
              </div>
            )}

            {/* Payment QR / Paid Confirmation */}
            {!isAwaitingWeighing && !isOrderCancelled && (
              dueAmount > 0 ? (
                <UpiQrCode
                  upiId={tenant.upiId}
                  payeeName={tenant.name}
                  amount={dueAmount}
                  orderNumber={order.orderNumber}
                  compact
                  showPayAppButton
                />
              ) : (
                <div className="px-3.5 py-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 text-xs font-semibold flex items-center justify-center gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>
                    Paid in Full{paymentModeLabel ? ` via ${paymentModeLabel}` : ''} · Thank you!
                  </span>
                </div>
              )
            )}

            {/* Slim Store Footer */}
            {(tenant.address || cleanStorePhone) && (
              <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2 text-xs text-slate-400">
                <span className="inline-flex items-center gap-1 min-w-0 truncate">
                  {tenant.address && (
                    <>
                      <MapPin className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">{tenant.address}</span>
                    </>
                  )}
                </span>

                {cleanStorePhone && (
                  <div className="flex items-center gap-1.5 shrink-0 print:hidden">
                    <a
                      href={`tel:+91${cleanStorePhone}`}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 font-medium hover:bg-slate-100 transition"
                    >
                      <Phone className="w-3.5 h-3.5" />
                      <span>Call</span>
                    </a>
                    <a
                      href={`https://wa.me/91${cleanStorePhone}?text=${encodeURIComponent(
                        `Hi ${tenant.name}, I have a question about my order ${order.orderNumber}.`,
                      )}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 font-medium hover:bg-emerald-100 transition"
                    >
                      <MessageCircle className="w-3.5 h-3.5" />
                      <span>WhatsApp</span>
                    </a>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
