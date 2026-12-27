export type OrderWaEvent =
  // Walk-in / Counter Orders
  | 'ORDER_CREATED'
  | 'ORDER_READY'
  | 'ORDER_DELIVERED'
  | 'PAYMENT_SUCCESSFUL'
  // Doorstep Pickup Phase (Customer -> Store)
  | 'PICKUP_REQUEST_ACCEPTED'
  | 'PICKUP_PARTNER_EN_ROUTE'
  | 'PICKUP_COLLECTED'
  | 'PICKUP_BILL_GENERATED'
  // Doorstep Drop Phase (Store -> Customer)
  | 'DROP_READY'
  | 'DROP_PARTNER_EN_ROUTE'
  | 'DROP_COMPLETED';

export const ALL_ORDER_WA_EVENTS: readonly OrderWaEvent[] = [
  'ORDER_CREATED',
  'ORDER_READY',
  'ORDER_DELIVERED',
  'PAYMENT_SUCCESSFUL',
  'PICKUP_REQUEST_ACCEPTED',
  'PICKUP_PARTNER_EN_ROUTE',
  'PICKUP_COLLECTED',
  'PICKUP_BILL_GENERATED',
  'DROP_READY',
  'DROP_PARTNER_EN_ROUTE',
  'DROP_COMPLETED',
];

export interface OrderNotificationContext {
  businessName: string;
  storePhone: string;
  storeAddress: string;
  customerName: string;
  orderNumber: string;
  publicToken: string;
  trackUrl: string;
  feedbackToken: string;
  feedbackUrl: string;
  isProFeedbackActive: boolean;
  totalPieces: number;
  totalWeightKg: number;
  itemLines: string[];
  itemListCompact: string;
  notesList: string[];
  notesSummary: string;
  hasNotes: boolean;
  photoUrls: string[];
  photoLinksCompact: string;
  hasPhotos: boolean;
  totalAmount: number;
  advancePaid: number;
  balanceDue: number;
  totalFormatted: string;
  advanceFormatted: string;
  balanceFormatted: string;
  paymentModeLabel: string;
  isFullyPaid: boolean;
  isPartiallyPaid: boolean;
  paymentStatusLabel: string;
  paymentParenSummary: string;
  paymentSummaryLine: string;
  isExpress: boolean;
  priorityLabel: string;
  expectedDeliveryStr: string;
  deliveredDateStr: string;
  rackLocation: string;
  pickupSlotDisplay: string;
}

export interface WhatsAppTemplateHelpers {
  formatInr: (amount: number) => string;
  formatPlainAmount: (amount: number) => string;
  formatDate: (value?: Date | string | null) => string;
  buildOwnerPaymentSummary: (ctx: OrderNotificationContext) => string;
  sanitizeParam: (raw: unknown, fallback?: string) => string;
}

export interface WhatsAppAlertTemplateConfig {
  recipient: 'CUSTOMER' | 'OWNER';
  envTemplateKey: string;
  fallbackEnvTemplateKey?: string;
  envParamsKey: string;
  defaultTemplateName: string;
  defaultParamCount: number;
  amazonParamCount?: number;
  includeTrackButton: boolean;
  supportsProFeedbackButton?: boolean;
  buildParams: (
    ctx: OrderNotificationContext,
    h: WhatsAppTemplateHelpers,
  ) => string[];
  buildAmazonParams?: (
    ctx: OrderNotificationContext,
    h: WhatsAppTemplateHelpers,
  ) => string[];
  composeText: (
    ctx: OrderNotificationContext,
    h: WhatsAppTemplateHelpers,
  ) => string;
}

const getItemsDisplay = (ctx: OrderNotificationContext): string =>
  ctx.itemListCompact || `${ctx.totalPieces} item(s)`;

/**
 * Single source of truth for all VastraDesk WhatsApp alert templates
 * (Walk-in Counter Orders + Doorstep Pickup & Drop Lifecycle + Owner Payment Alerts).
 */
export const WHATSAPP_ALERT_TEMPLATES: Record<
  OrderWaEvent,
  WhatsAppAlertTemplateConfig
> = {
  // ── Walk-in / Counter Order Lifecycle ──────────────────────────────────────
  ORDER_CREATED: {
    recipient: 'CUSTOMER',
    envTemplateKey: 'META_WA_TEMPLATE_ORDER_CREATED',
    envParamsKey: 'META_WA_PARAMS_ORDER_CREATED',
    defaultTemplateName: 'vastradesk_order_confirmed',
    defaultParamCount: 5,
    amazonParamCount: 9,
    includeTrackButton: true,
    buildParams: (ctx, h) => [
      ctx.customerName,
      ctx.orderNumber,
      ctx.businessName,
      getItemsDisplay(ctx),
      h.formatPlainAmount(ctx.isFullyPaid ? ctx.totalAmount : ctx.advancePaid),
    ],
    buildAmazonParams: (ctx, h) => [
      ctx.businessName,
      ctx.customerName,
      ctx.orderNumber,
      String(ctx.totalPieces),
      h.formatPlainAmount(ctx.totalAmount),
      h.formatPlainAmount(ctx.advancePaid),
      h.formatPlainAmount(ctx.balanceDue),
      ctx.expectedDeliveryStr,
      ctx.isExpress ? 'Express Priority' : 'Standard',
      ctx.businessName,
    ],
    composeText: (ctx) =>
      [
        `Hello *${ctx.customerName}*,`,
        ``,
        `Your order *${ctx.orderNumber}* at *${ctx.businessName}* has been confirmed.`,
        `• *Items:* ${getItemsDisplay(ctx)}`,
        `• *Total Bill:* *${ctx.totalFormatted}*`,
        `• *Expected Delivery:* ${ctx.expectedDeliveryStr}`,
        ``,
        `Tap *View Bill* below to track your order.`,
      ].join('\n'),
  },

  ORDER_READY: {
    recipient: 'CUSTOMER',
    envTemplateKey: 'META_WA_TEMPLATE_ORDER_READY',
    envParamsKey: 'META_WA_PARAMS_ORDER_READY',
    defaultTemplateName: 'vastradesk_order_ready',
    defaultParamCount: 5,
    amazonParamCount: 4,
    includeTrackButton: true,
    buildParams: (ctx, h) => [
      ctx.customerName,
      ctx.orderNumber,
      ctx.businessName,
      getItemsDisplay(ctx),
      h.formatPlainAmount(ctx.balanceDue),
    ],
    buildAmazonParams: (ctx, h) => [
      ctx.customerName,
      ctx.orderNumber,
      ctx.businessName,
      h.formatPlainAmount(ctx.balanceDue),
    ],
    composeText: (ctx) =>
      [
        `Good news, *${ctx.customerName}*! ✨`,
        ``,
        `Your order *${ctx.orderNumber}* at *${ctx.businessName}* is ready for pickup.`,
        `• *Items:* ${getItemsDisplay(ctx)}`,
        `• *Balance Due:* *${ctx.balanceFormatted}*`,
        ``,
        `Tap *View Bill* below for full details.`,
      ].join('\n'),
  },

  ORDER_DELIVERED: {
    recipient: 'CUSTOMER',
    envTemplateKey: 'META_WA_TEMPLATE_ORDER_DELIVERED',
    envParamsKey: 'META_WA_PARAMS_ORDER_DELIVERED',
    defaultTemplateName: 'vastradesk_order_delivered',
    defaultParamCount: 5,
    amazonParamCount: 5,
    includeTrackButton: true,
    supportsProFeedbackButton: true,
    buildParams: (ctx, h) => [
      ctx.customerName,
      ctx.orderNumber,
      ctx.businessName,
      getItemsDisplay(ctx),
      h.formatPlainAmount(ctx.isFullyPaid ? ctx.totalAmount : ctx.advancePaid),
    ],
    buildAmazonParams: (ctx) => {
      const paymentDisplay = ctx.isFullyPaid
        ? `PAID (${ctx.totalFormatted}${ctx.paymentModeLabel ? ` via ${ctx.paymentModeLabel}` : ''})`
        : `${ctx.paymentStatusLabel} (Due: ${ctx.balanceFormatted})`;
      return [
        ctx.businessName,
        ctx.customerName,
        ctx.orderNumber,
        ctx.deliveredDateStr,
        paymentDisplay,
      ];
    },
    composeText: (ctx, h) => {
      const paidDisplay = h.formatInr(
        ctx.isFullyPaid ? ctx.totalAmount : ctx.advancePaid,
      );
      return [
        `Thank you, *${ctx.customerName}*! ✨`,
        ``,
        `Order *${ctx.orderNumber}* from *${ctx.businessName}* has been delivered.`,
        `• *Items:* ${getItemsDisplay(ctx)}`,
        `• *Paid:* *${paidDisplay}*`,
        ``,
        `Tap *View Bill* below to view your receipt or share quick feedback 😊`,
      ].join('\n');
    },
  },

  PAYMENT_SUCCESSFUL: {
    recipient: 'OWNER',
    envTemplateKey: 'META_WA_TEMPLATE_PAYMENT_SUCCESSFUL',
    envParamsKey: 'META_WA_PARAMS_PAYMENT_SUCCESSFUL',
    defaultTemplateName: 'payment_successful',
    defaultParamCount: 4,
    includeTrackButton: false,
    buildParams: (ctx, h) => [
      ctx.businessName,
      ctx.orderNumber,
      h.buildOwnerPaymentSummary(ctx),
      h.formatDate(new Date()),
    ],
    composeText: (ctx, h) =>
      [
        `Hi ${ctx.businessName}, Order #${ctx.orderNumber} is completed and payment is received.`,
        `Summary: ${h.buildOwnerPaymentSummary(ctx)}`,
        `Settled on: ${h.formatDate(new Date())}`,
      ].join('\n'),
  },

  // ── Doorstep Pickup Phase (Customer -> Store) ──────────────────────────────
  PICKUP_REQUEST_ACCEPTED: {
    recipient: 'CUSTOMER',
    envTemplateKey: 'META_WA_TEMPLATE_PICKUP_ACCEPTED',
    envParamsKey: 'META_WA_PARAMS_PICKUP_ACCEPTED',
    defaultTemplateName: 'pickup_order_request_accepted',
    defaultParamCount: 4,
    includeTrackButton: true,
    buildParams: (ctx) => [
      ctx.customerName,
      ctx.orderNumber,
      ctx.businessName,
      ctx.pickupSlotDisplay,
    ],
    composeText: (ctx) =>
      [
        `Hello *${ctx.customerName}*,`,
        ``,
        `Your doorstep pickup request (*${ctx.orderNumber}*) with *${ctx.businessName}* has been approved!`,
        `• *Pickup Slot:* ${ctx.pickupSlotDisplay}`,
        ``,
        `Our delivery partner will arrive during your chosen slot. Track live status anytime:`,
        ctx.trackUrl,
      ].join('\n'),
  },

  PICKUP_PARTNER_EN_ROUTE: {
    recipient: 'CUSTOMER',
    envTemplateKey: 'META_WA_TEMPLATE_PICKUP_EN_ROUTE',
    fallbackEnvTemplateKey: 'META_WA_TEMPLATE_PICKUP_RIDER_INPROGRESS',
    envParamsKey: 'META_WA_PARAMS_PICKUP_RIDER_INPROGRESS',
    defaultTemplateName: 'pickup_order_rider_inprogress',
    defaultParamCount: 4,
    includeTrackButton: true,
    buildParams: (ctx) => [
      ctx.customerName,
      ctx.orderNumber,
      ctx.businessName,
      'on the way to pick up your laundry',
    ],
    composeText: (ctx) =>
      [
        `Hello *${ctx.customerName}*,`,
        ``,
        `Our delivery partner from *${ctx.businessName}* is on the way to pick up your laundry for order *${ctx.orderNumber}*.`,
        ``,
        `Track live status:`,
        ctx.trackUrl,
      ].join('\n'),
  },

  PICKUP_COLLECTED: {
    recipient: 'CUSTOMER',
    envTemplateKey: 'META_WA_TEMPLATE_PICKUP_COLLECTED',
    fallbackEnvTemplateKey: 'META_WA_TEMPLATE_PICKUP_CONFIRMED',
    envParamsKey: 'META_WA_PARAMS_PICKUP_CONFIRMED',
    defaultTemplateName: 'pickup_order_confirmed',
    defaultParamCount: 3,
    includeTrackButton: true,
    buildParams: (ctx) => [
      ctx.customerName,
      ctx.orderNumber,
      ctx.businessName,
    ],
    composeText: (ctx) =>
      [
        `Hello *${ctx.customerName}*,`,
        ``,
        `Your laundry for order *${ctx.orderNumber}* has been collected by *${ctx.businessName}*.`,
        ``,
        `We will share your itemized bill and expected delivery date shortly once inspected at our store. Track live status:`,
        ctx.trackUrl,
      ].join('\n'),
  },

  PICKUP_BILL_GENERATED: {
    recipient: 'CUSTOMER',
    envTemplateKey: 'META_WA_TEMPLATE_PICKUP_BILL',
    envParamsKey: 'META_WA_PARAMS_PICKUP_BILL',
    defaultTemplateName: 'pickup_order_bill',
    defaultParamCount: 6,
    includeTrackButton: true,
    buildParams: (ctx, h) => [
      ctx.customerName,
      ctx.orderNumber,
      ctx.businessName,
      getItemsDisplay(ctx),
      h.formatPlainAmount(ctx.totalAmount),
      ctx.expectedDeliveryStr,
    ],
    composeText: (ctx) =>
      [
        `Hello *${ctx.customerName}*,`,
        ``,
        `Your doorstep pickup order *${ctx.orderNumber}* at *${ctx.businessName}* has been reviewed and billed.`,
        `• *Items:* ${getItemsDisplay(ctx)}`,
        `• *Estimated Bill:* *${ctx.totalFormatted}*`,
        `• *Expected Delivery:* ${ctx.expectedDeliveryStr}`,
        ``,
        `Tap *View Bill* below to review or pay via UPI:`,
        ctx.trackUrl,
      ].join('\n'),
  },

  // ── Doorstep Drop Phase (Store -> Customer) ────────────────────────────────
  DROP_READY: {
    recipient: 'CUSTOMER',
    envTemplateKey: 'META_WA_TEMPLATE_DROP_READY',
    fallbackEnvTemplateKey: 'META_WA_TEMPLATE_PICKUP_READY_FOR_DROP',
    envParamsKey: 'META_WA_PARAMS_PICKUP_READY_FOR_DROP',
    defaultTemplateName: 'pickup_order_ready_for_drop',
    defaultParamCount: 5,
    includeTrackButton: true,
    buildParams: (ctx, h) => [
      ctx.customerName,
      ctx.orderNumber,
      ctx.businessName,
      getItemsDisplay(ctx),
      h.formatPlainAmount(ctx.balanceDue),
    ],
    composeText: (ctx) =>
      [
        `Good news, *${ctx.customerName}*! ✨`,
        ``,
        `Your order *${ctx.orderNumber}* at *${ctx.businessName}* is cleaned, pressed, and ready for doorstep delivery.`,
        `• *Items:* ${getItemsDisplay(ctx)}`,
        `• *Balance Due:* *${ctx.balanceFormatted}* (UPI or Cash on delivery)`,
        ``,
        `Our delivery partner will reach you soon. Tap *View Bill & Pay* below to track delivery or pay via UPI:`,
        ctx.trackUrl,
      ].join('\n'),
  },

  DROP_PARTNER_EN_ROUTE: {
    recipient: 'CUSTOMER',
    envTemplateKey: 'META_WA_TEMPLATE_DROP_EN_ROUTE',
    fallbackEnvTemplateKey: 'META_WA_TEMPLATE_PICKUP_RIDER_INPROGRESS',
    envParamsKey: 'META_WA_PARAMS_DROP_EN_ROUTE',
    defaultTemplateName: 'pickup_order_rider_inprogress',
    defaultParamCount: 4,
    includeTrackButton: true,
    buildParams: (ctx, h) => [
      ctx.customerName,
      ctx.orderNumber,
      ctx.businessName,
      ctx.balanceDue > 0
        ? `on the way to deliver your clothes (Balance due: ₹${h.formatPlainAmount(ctx.balanceDue)} via UPI or Cash)`
        : 'on the way to deliver your clothes (Paid in full)',
    ],
    composeText: (ctx) =>
      [
        `Hello *${ctx.customerName}*,`,
        ``,
        `Our delivery partner from *${ctx.businessName}* is on the way to deliver your clothes for order *${ctx.orderNumber}*.`,
        ctx.balanceDue > 0
          ? `• *Balance Due:* *${ctx.balanceFormatted}* (Pay via UPI or Cash on delivery)`
          : `• *Payment:* Paid in full`,
        ``,
        `Track live status:`,
        ctx.trackUrl,
      ].join('\n'),
  },

  DROP_COMPLETED: {
    recipient: 'CUSTOMER',
    envTemplateKey: 'META_WA_TEMPLATE_DROP_COMPLETED',
    fallbackEnvTemplateKey: 'META_WA_TEMPLATE_PICKUP_COMPLETED',
    envParamsKey: 'META_WA_PARAMS_PICKUP_COMPLETED',
    defaultTemplateName: 'vastradesk_order_delivered',
    defaultParamCount: 5,
    includeTrackButton: true,
    supportsProFeedbackButton: true,
    buildParams: (ctx, h) => [
      ctx.customerName,
      ctx.orderNumber,
      ctx.businessName,
      getItemsDisplay(ctx),
      h.formatPlainAmount(ctx.isFullyPaid ? ctx.totalAmount : ctx.advancePaid),
    ],
    composeText: (ctx, h) => {
      const paidDisplay = h.formatInr(
        ctx.isFullyPaid ? ctx.totalAmount : ctx.advancePaid,
      );
      const modeSuffix = ctx.paymentModeLabel ? ` via ${ctx.paymentModeLabel}` : '';
      return [
        `Thank you, *${ctx.customerName}*! ✨`,
        ``,
        `Your doorstep order *${ctx.orderNumber}* from *${ctx.businessName}* is completed and delivered.`,
        `• *Items:* ${getItemsDisplay(ctx)}`,
        `• *Paid:* *${paidDisplay}*${modeSuffix}`,
        ``,
        `View your digital receipt anytime:`,
        ctx.trackUrl,
      ].join('\n');
    },
  },
};

export function resolveWhatsAppTemplateMeta(
  event: OrderWaEvent,
  ctx: OrderNotificationContext,
): {
  config: WhatsAppAlertTemplateConfig;
  templateName: string;
  useDeliveredProTemplate: boolean;
  duplicateMatchNames: string[];
} {
  const config = WHATSAPP_ALERT_TEMPLATES[event];
  const deliveredDefault =
    process.env.META_WA_TEMPLATE_ORDER_DELIVERED?.trim() || 'vastradesk_order_delivered';
  const deliveredProTemplate =
    process.env.META_WA_TEMPLATE_ORDER_DELIVERED_PRO?.trim() || '';

  const fallbackDefault =
    event === 'DROP_COMPLETED' ? deliveredDefault : config.defaultTemplateName;
  const baseTemplateName =
    process.env[config.envTemplateKey]?.trim() ||
    (config.fallbackEnvTemplateKey
      ? process.env[config.fallbackEnvTemplateKey]?.trim()
      : '') ||
    fallbackDefault;

  const useDeliveredProTemplate =
    event === 'ORDER_DELIVERED' &&
    ctx.isProFeedbackActive &&
    Boolean(ctx.feedbackToken) &&
    Boolean(deliveredProTemplate);

  const templateName = useDeliveredProTemplate
    ? deliveredProTemplate
    : baseTemplateName;

  const duplicateMatchNames =
    event === 'ORDER_DELIVERED'
      ? [baseTemplateName, deliveredProTemplate].filter(Boolean)
      : [templateName];

  return {
    config,
    templateName,
    useDeliveredProTemplate,
    duplicateMatchNames,
  };
}

export function resolveWhatsAppParamCount(
  event: OrderWaEvent,
  isAmazonStyle: boolean,
): number {
  const config = WHATSAPP_ALERT_TEMPLATES[event];
  const fallbackCount =
    isAmazonStyle && config.amazonParamCount !== undefined
      ? config.amazonParamCount
      : config.defaultParamCount;

  const raw = process.env[config.envParamsKey]?.trim();
  if (!raw) return fallbackCount;
  const parsed = Number(raw);
  if (Number.isNaN(parsed) || parsed < 0) return fallbackCount;
  return Math.floor(parsed);
}

export function buildWhatsAppTemplateParams(
  event: OrderWaEvent,
  ctx: OrderNotificationContext,
  paramCount: number,
  isAmazonStyle: boolean,
  helpers: WhatsAppTemplateHelpers,
): string[] {
  const config = WHATSAPP_ALERT_TEMPLATES[event];
  const values =
    isAmazonStyle && config.buildAmazonParams
      ? config.buildAmazonParams(ctx, helpers)
      : config.buildParams(ctx, helpers);
  return values.slice(0, paramCount).map((v) => helpers.sanitizeParam(v));
}

export function composeWhatsAppAlertText(
  event: OrderWaEvent,
  ctx: OrderNotificationContext,
  helpers: WhatsAppTemplateHelpers,
): string {
  return WHATSAPP_ALERT_TEMPLATES[event].composeText(ctx, helpers);
}
