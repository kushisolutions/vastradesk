import { Inject, Injectable, Logger, OnModuleInit, Optional } from '@nestjs/common';
import { PrismaService } from '../../common/prisma/prisma.service';
import { EVENT_BUS } from '../../common/events/event-bus.interface';
import { runtimeCache } from '../../common/cache/runtime-cache';
import { hasActiveProSubscription } from '../../common/billing/entitlements.util';
import {
  consumeWhatsAppQuota,
  WhatsAppQuotaSnapshot,
} from '../../common/billing/wa-quota.helper';

export type OrderWaEvent =
  | 'ORDER_CREATED'
  | 'ORDER_READY'
  | 'ORDER_DELIVERED'
  | 'PAYMENT_SUCCESSFUL';

export interface OrderWaEventPayload {
  tenantId: string;
  orderId: string;
}

export interface SendOrderNotificationResult {
  sent: boolean;
  status: string;
  quotaExceeded?: boolean;
  quota?: WhatsAppQuotaSnapshot;
  providerMessageId?: string | null;
  errorMessage?: string | null;
  formattedMessage?: string;
}

interface OrderNotificationContext {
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
}

@Injectable()
export class WhatsAppWorker implements OnModuleInit {
  private readonly logger = new Logger(WhatsAppWorker.name);
  private readonly inboundSessions = new Map<string, number>();

  constructor(
    private readonly prisma: PrismaService,
    @Optional() @Inject(EVENT_BUS) private readonly eventBus?: any,
  ) {}

  async onModuleInit() {
    const explicitSubscribe = process.env.WHATSAPP_EVENT_BUS_SUBSCRIBE?.trim().toLowerCase();
    const shouldSubscribeEventBus =
      explicitSubscribe === 'true' ||
      (explicitSubscribe !== 'false' && !process.env.RABBITMQ_URL?.trim());

    if (shouldSubscribeEventBus && this.eventBus && typeof this.eventBus.subscribe === 'function') {
      const events: OrderWaEvent[] = [
        'ORDER_CREATED',
        'ORDER_READY',
        'ORDER_DELIVERED',
        'PAYMENT_SUCCESSFUL',
      ];
      for (const evt of events) {
        await this.eventBus
          .subscribe(evt, async (payload: OrderWaEventPayload) => {
            if (payload?.tenantId && payload?.orderId) {
              await this.sendOrderNotification(payload.tenantId, payload.orderId, evt);
            }
          })
          .catch((err: Error) =>
            this.logger.warn(`EventBus subscribe(${evt}) failed: ${err.message}`),
          );
      }
      this.logger.log('WhatsAppWorker subscribed to EVENT_BUS order events');
    } else {
      this.logger.log(
        'WhatsAppWorker skipping EVENT_BUS order subscriptions (handled by WHATSAPP_QUEUE / WhatsAppConsumer)',
      );
    }

    this.logger.log('WhatsAppWorker subscribed and ready for Meta Cloud API');
  }

  normalizeIndianPhone(raw: string): string {
    const digits = (raw || '').replace(/\D/g, '');
    if (digits.length === 10) return `91${digits}`;
    if (digits.length === 11 && digits.startsWith('0')) return `91${digits.slice(1)}`;
    return digits;
  }

  private resolveStoreOwnerPhone(tenant: any): string {
    const candidates = [
      tenant?.ownerPhone,
      tenant?.contactPhone,
      tenant?.whatsappPhone,
      tenant?.phone,
      process.env.META_WA_OWNER_FALLBACK_PHONE,
    ];
    for (const raw of candidates) {
      const norm = this.normalizeIndianPhone(String(raw || ''));
      if (norm.length >= 12) return norm;
    }
    return '';
  }

  private sanitizeMetaParam(raw: unknown, fallback = 'None'): string {
    const cleaned = String(raw ?? '')
      .replace(/[\r\n\t]+/g, ' ')
      .replace(/\s{2,}/g, ' ')
      .trim();
    return cleaned || fallback;
  }

  private getConfiguredParamCount(event: OrderWaEvent, defaultCount: number): number {
    const envKey =
      event === 'ORDER_CREATED'
        ? 'META_WA_PARAMS_ORDER_CREATED'
        : event === 'ORDER_READY'
          ? 'META_WA_PARAMS_ORDER_READY'
          : event === 'PAYMENT_SUCCESSFUL'
            ? 'META_WA_PARAMS_PAYMENT_SUCCESSFUL'
            : 'META_WA_PARAMS_ORDER_DELIVERED';
    const raw = process.env[envKey]?.trim();
    if (raw === undefined || raw === '') return defaultCount;
    const parsed = Number(raw);
    if (Number.isNaN(parsed) || parsed < 0) return defaultCount;
    return Math.floor(parsed);
  }

  private formatDate(value: Date | string | null | undefined): string {
    const date = value ? new Date(value) : new Date();
    if (Number.isNaN(date.getTime())) return '—';
    return date.toLocaleDateString('en-IN', {
      timeZone: 'Asia/Kolkata',
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  }

  private formatInr(amount: number): string {
    const rounded = Math.round(Number(amount) || 0);
    return `₹${rounded.toLocaleString('en-IN')}`;
  }

  private formatPlainAmount(amount: number): string {
    return String(Math.round(Number(amount) || 0));
  }

  private formatWeightKg(weight: number): string {
    const rounded = Number(Number(weight || 0).toFixed(2));
    return Number.isInteger(rounded) ? `${rounded} kg` : `${rounded.toFixed(2)} kg`;
  }

  private formatPaymentMode(raw?: string | null): string {
    const up = String(raw || '').trim().toUpperCase();
    if (!up) return '';
    if (up === 'UPI') return 'UPI';
    if (up === 'CASH') return 'Cash';
    if (up === 'CARD') return 'Card';
    return up;
  }

  buildOrderContext(tenant: any, order: any): OrderNotificationContext {
    const publicBase = (process.env.APP_PUBLIC_URL || 'https://vastradesk.co.in')
      .trim()
      .replace(/\/$/, '');
    const publicToken = String(order?.publicToken || '').trim();
    const trackUrl = `${publicBase}/track/${publicToken}`;
    const isProFeedbackActive = hasActiveProSubscription(tenant);
    const feedbackToken =
      isProFeedbackActive && order?.feedbackToken ? String(order.feedbackToken).trim() : '';
    const feedbackUrl = feedbackToken ? `${publicBase}/feedback/${feedbackToken}` : '';

    const businessName = String(tenant?.name || 'VastraDesk').trim();
    const storePhone = String(tenant?.phone || '').trim();
    const storeAddress = String(tenant?.address || '').trim();
    const customerName = String(order?.customer?.name || 'Customer').trim();
    const orderNumber = String(order?.orderNumber || '').trim();

    const items = Array.isArray(order?.items) ? order.items : [];
    const totalPieces = items.reduce(
      (sum: number, item: any) => sum + Math.max(1, Number(item?.quantity || 1)),
      0,
    );

    const itemLines: string[] = [];
    const itemCompactParts: string[] = [];
    const notesList: string[] = [];
    const photoUrls: string[] = [];
    const seenNotes = new Set<string>();
    const seenPhotos = new Set<string>();
    let totalWeightKg = 0;

    const addNote = (rawNote?: string | null) => {
      const clean = String(rawNote || '')
        .replace(/^express\s*[-:·]?\s*/i, '')
        .trim();
      if (!clean || clean.toLowerCase() === 'express') return;
      const key = clean.toLowerCase();
      if (!seenNotes.has(key)) {
        seenNotes.add(key);
        notesList.push(clean);
      }
    };

    const addPhoto = (rawUrl?: string | null) => {
      const clean = String(rawUrl || '').trim();
      if (!clean || clean.startsWith('data:')) return;
      if (!seenPhotos.has(clean)) {
        seenPhotos.add(clean);
        photoUrls.push(clean);
      }
    };

    for (const item of items) {
      const garmentName = String(
        item?.service?.itemName || item?.service?.name || 'Garment',
      )
        .replace(/^\[ARCHIVED\]\s*/, '')
        .trim();
      const serviceName = String(item?.service?.serviceType || '').trim();
      const qty = Math.max(1, Number(item?.quantity || 1));
      const unit = String(item?.pricingUnit || item?.service?.pricingUnit || 'PIECE').toUpperCase();
      const weightVal = Number(item?.weightKg || 0);

      if (unit === 'KG' && weightVal > 0) {
        totalWeightKg = Number((totalWeightKg + weightVal).toFixed(2));
        const wtText = this.formatWeightKg(weightVal);
        const serviceSuffix = serviceName ? ` (${serviceName})` : '';
        itemLines.push(`• ${wtText} (${qty} pcs) ${garmentName}${serviceSuffix}`);
        itemCompactParts.push(`${wtText} (${qty} pcs) ${garmentName}${serviceSuffix}`);
      } else {
        itemLines.push(
          `• ${qty}x ${garmentName}${serviceName ? ` (${serviceName})` : ''}`,
        );
        itemCompactParts.push(
          `${qty}x ${garmentName}${serviceName ? ` (${serviceName})` : ''}`,
        );
      }

      const rawItemNotes = String(item?.itemNotes || '').trim();
      if (rawItemNotes) {
        addNote(rawItemNotes);
      }
    }

    const orderWeightRollup = Number(order?.totalWeightKg || 0);
    if (orderWeightRollup > totalWeightKg) {
      totalWeightKg = Number(orderWeightRollup.toFixed(2));
    }

    const garmentPhotos = Array.isArray(order?.garmentPhotos) ? order.garmentPhotos : [];
    for (const p of garmentPhotos) {
      addNote(p?.note);
      addPhoto(p?.url);
    }

    const itemListCompactRaw =
      itemCompactParts.slice(0, 4).join(', ') +
      (itemCompactParts.length > 4 ? `, +${itemCompactParts.length - 4} more` : '');
    const itemListCompact =
      itemListCompactRaw.length > 160
        ? `${itemListCompactRaw.slice(0, 157)}...`
        : itemListCompactRaw;

    const totalAmount = Math.max(0, Math.round(Number(order?.totalAmount || 0)));
    const advancePaid = Math.max(0, Math.round(Number(order?.paidAmount || 0)));
    const balanceDue = Math.max(0, totalAmount - advancePaid);
    const isFullyPaid = totalAmount === 0 ? true : balanceDue <= 0;
    const isPartiallyPaid = !isFullyPaid && advancePaid > 0;
    const paymentModeLabel = this.formatPaymentMode(order?.paymentMode);

    const totalFormatted = this.formatInr(totalAmount);
    const advanceFormatted = this.formatInr(advancePaid);
    const balanceFormatted = this.formatInr(balanceDue);

    const paymentStatusLabel = isFullyPaid
      ? 'PAID'
      : isPartiallyPaid
        ? 'PARTIALLY PAID'
        : 'UNPAID';

    let paymentParenSummary: string;
    if (isFullyPaid && totalAmount > 0) {
      paymentParenSummary = `Paid: ${advanceFormatted}${
        paymentModeLabel ? ` via ${paymentModeLabel}` : ''
      }`;
    } else if (isPartiallyPaid) {
      paymentParenSummary = `Total: ${totalFormatted}, Paid: ${advanceFormatted}, Balance Due: ${balanceFormatted}`;
    } else {
      paymentParenSummary = `Total: ${totalFormatted}, Balance Due: ${balanceFormatted}`;
    }

    let paymentSummaryLine: string;
    if (isFullyPaid && totalAmount > 0) {
      paymentSummaryLine = `Total: ${totalFormatted} · Paid: ${advanceFormatted}${
        paymentModeLabel ? ` (${paymentModeLabel})` : ''
      } · PAID`;
    } else if (isPartiallyPaid) {
      paymentSummaryLine = `Total: ${totalFormatted} · Paid: ${advanceFormatted}${
        paymentModeLabel ? ` (${paymentModeLabel})` : ''
      } · Balance Due: ${balanceFormatted}`;
    } else {
      paymentSummaryLine = `Total: ${totalFormatted} · Balance Due: ${balanceFormatted}`;
    }

    const isExpress =
      Boolean(order?.expressDelivery) || Number(order?.expressFee || 0) > 0;
    const priorityLabel = isExpress ? 'Express' : 'Standard';
    const expectedDeliveryStr = this.formatDate(order?.expectedDeliveryAt);
    const deliveredDateStr = this.formatDate(order?.deliveredAt || new Date());
    const rackLocation = String(order?.rackLocation || '').trim();

    const hasNotes = notesList.length > 0;
    const notesSummary = hasNotes ? notesList.join(', ') : 'None';
    const hasPhotos = photoUrls.length > 0;
    const photoLinksCompact = hasPhotos ? photoUrls.slice(0, 3).join(', ') : '';

    return {
      businessName,
      storePhone,
      storeAddress,
      customerName,
      orderNumber,
      publicToken,
      trackUrl,
      feedbackToken,
      feedbackUrl,
      isProFeedbackActive,
      totalPieces,
      totalWeightKg,
      itemLines,
      itemListCompact,
      notesList,
      notesSummary,
      hasNotes,
      photoUrls,
      photoLinksCompact,
      hasPhotos,
      totalAmount,
      advancePaid,
      balanceDue,
      totalFormatted,
      advanceFormatted,
      balanceFormatted,
      paymentModeLabel,
      isFullyPaid,
      isPartiallyPaid,
      paymentStatusLabel,
      paymentParenSummary,
      paymentSummaryLine,
      isExpress,
      priorityLabel,
      expectedDeliveryStr,
      deliveredDateStr,
      rackLocation,
    };
  }

  private isTenantSubscriptionActive(tenant: any): boolean {
    if (!tenant) return false;
    const nowMs = Date.now();
    const tier = String(tenant.planTier || 'TRIAL').toUpperCase();
    const subStatus = String(
      tenant.subscriptionStatus || (tier === 'TRIAL' ? 'TRIALING' : 'ACTIVE'),
    ).toUpperCase();

    if (
      subStatus === 'EXPIRED' ||
      subStatus === 'SUSPENDED' ||
      subStatus === 'HALTED' ||
      subStatus === 'CANCELLED'
    ) {
      return false;
    }

    if ((tier === 'TRIAL' || subStatus === 'TRIALING') && tenant.trialEndsAt) {
      const trialEndMs = new Date(tenant.trialEndsAt).getTime();
      if (!Number.isNaN(trialEndMs) && nowMs > trialEndMs) return false;
    }

    if (subStatus === 'ACTIVE' && tenant.currentPeriodEnd) {
      const periodEndMs = new Date(tenant.currentPeriodEnd).getTime();
      if (!Number.isNaN(periodEndMs) && nowMs > periodEndMs) return false;
    }

    return true;
  }

  composeOrderReceivedMessage(ctx: OrderNotificationContext): string {
    const itemsDisplay = ctx.itemListCompact || `${ctx.totalPieces} item(s)`;
    const lines = [
      `Hello *${ctx.customerName}*,`,
      ``,
      `Your order *${ctx.orderNumber}* at *${ctx.businessName}* has been confirmed.`,
      `• *Items:* ${itemsDisplay}`,
      `• *Total Bill:* *${ctx.totalFormatted}*`,
      `• *Expected Delivery:* ${ctx.expectedDeliveryStr}`,
      ``,
      `Tap *View Bill* below to track your order.`,
    ];
    return lines.join('\n');
  }

  composeReadyForPickupMessage(ctx: OrderNotificationContext): string {
    const itemsDisplay = ctx.itemListCompact || `${ctx.totalPieces} item(s)`;
    const lines = [
      `Good news, *${ctx.customerName}*! ✨`,
      ``,
      `Your order *${ctx.orderNumber}* at *${ctx.businessName}* is ready for pickup.`,
      `• *Items:* ${itemsDisplay}`,
      `• *Balance Due:* *${ctx.balanceFormatted}*`,
      ``,
      `Tap *View Bill* below for full details.`,
    ];
    return lines.join('\n');
  }

  composeOrderDeliveredMessage(ctx: OrderNotificationContext): string {
    const itemsDisplay = ctx.itemListCompact || `${ctx.totalPieces} item(s)`;
    const paidAmount = ctx.isFullyPaid ? ctx.totalAmount : ctx.advancePaid;
    const paidDisplay = this.formatInr(paidAmount);
    const lines = [
      `Thank you, *${ctx.customerName}*! ✨`,
      ``,
      `Order *${ctx.orderNumber}* from *${ctx.businessName}* has been delivered.`,
      `• *Items:* ${itemsDisplay}`,
      `• *Paid:* *${paidDisplay}*`,
      ``,
      `Tap *View Bill* below to view your receipt or share quick feedback 😊`,
    ];
    return lines.join('\n');
  }

  composePaymentSuccessfulMessage(ctx: OrderNotificationContext): string {
    const summary = this.buildOwnerPaymentSummary(ctx);
    const settledDate = this.formatDate(new Date());
    return [
      `Hi ${ctx.businessName}, Order #${ctx.orderNumber} is completed and payment is received.`,
      `Summary: ${summary}`,
      `Settled on: ${settledDate}`,
    ].join('\n');
  }

  renderMessageForEvent(tenant: any, order: any, event: OrderWaEvent): string {
    const ctx = this.buildOrderContext(tenant, order);
    if (event === 'ORDER_CREATED') return this.composeOrderReceivedMessage(ctx);
    if (event === 'ORDER_READY') return this.composeReadyForPickupMessage(ctx);
    if (event === 'PAYMENT_SUCCESSFUL') return this.composePaymentSuccessfulMessage(ctx);
    return this.composeOrderDeliveredMessage(ctx);
  }

  private buildOwnerPaymentSummary(ctx: OrderNotificationContext): string {
    const itemsPart = ctx.itemListCompact || `${ctx.totalPieces} pcs`;
    const modePart = ctx.paymentModeLabel ? ` via ${ctx.paymentModeLabel}` : '';
    const paidAmt = ctx.isFullyPaid ? ctx.totalFormatted : ctx.advanceFormatted;
    const qtyPrefix =
      ctx.totalWeightKg > 0
        ? `${this.formatWeightKg(ctx.totalWeightKg)} · ${ctx.totalPieces} pcs`
        : `${ctx.totalPieces} pcs`;
    return `${ctx.customerName} · ${qtyPrefix} (${itemsPart}) · Total ${ctx.totalFormatted}, Paid ${paidAmt}${modePart}`;
  }

  private isAmazonTemplateStyle(): boolean {
    return (
      String(process.env.META_WA_TEMPLATE_STYLE || 'legacy')
        .trim()
        .toLowerCase() === 'amazon'
    );
  }

  private areTemplateButtonsEnabled(): boolean {
    return (
      String(process.env.META_WA_ENABLE_BUTTONS || 'true')
        .trim()
        .toLowerCase() !== 'false'
    );
  }

  private getHeaderImageUrl(): string {
    const explicitUrl = String(process.env.META_WA_HEADER_IMAGE_URL || '').trim();
    if (explicitUrl) return explicitUrl;
    const enableDefaultHeader =
      String(process.env.META_WA_ENABLE_HEADER_IMAGE || 'true')
        .trim()
        .toLowerCase() !== 'false';
    if (!enableDefaultHeader) return '';
    const publicBase = (process.env.APP_PUBLIC_URL || 'https://vastradesk.co.in')
      .trim()
      .replace(/\/$/, '');
    return `${publicBase}/VastraDesklogo.jpeg`;
  }

  private buildHeaderComponents(): Array<Record<string, any>> {
    const imageUrl = this.getHeaderImageUrl();
    if (!imageUrl) return [];
    return [
      {
        type: 'header',
        parameters: [
          {
            type: 'image',
            image: { link: imageUrl },
          },
        ],
      },
    ];
  }

  private buildButtonComponents(
    ctx: OrderNotificationContext,
    event: OrderWaEvent,
    includeFeedbackButton: boolean,
  ): Array<Record<string, any>> {
    if (event === 'PAYMENT_SUCCESSFUL') return [];
    if (!this.areTemplateButtonsEnabled()) return [];
    const buttons: Array<Record<string, any>> = [];
    const tokenParam = this.sanitizeMetaParam(ctx.publicToken, 'order');
    buttons.push({
      type: 'button',
      sub_type: 'url',
      index: '0',
      parameters: [{ type: 'text', text: tokenParam }],
    });

    if (
      event === 'ORDER_DELIVERED' &&
      includeFeedbackButton &&
      ctx.isProFeedbackActive &&
      ctx.feedbackToken
    ) {
      buttons.push({
        type: 'button',
        sub_type: 'url',
        index: '1',
        parameters: [{ type: 'text', text: this.sanitizeMetaParam(ctx.feedbackToken, 'rate') }],
      });
    }
    return buttons;
  }

  private buildTemplateParams(
    ctx: OrderNotificationContext,
    event: OrderWaEvent,
    paramCount: number,
  ): string[] {
    if (event === 'PAYMENT_SUCCESSFUL') {
      const ordered4 = [
        ctx.businessName,
        ctx.orderNumber,
        this.buildOwnerPaymentSummary(ctx),
        this.formatDate(new Date()),
      ];
      return ordered4.slice(0, paramCount).map((v) => this.sanitizeMetaParam(v));
    }

    const itemsSummary = ctx.itemListCompact || `${ctx.totalPieces} item(s)`;
    const plainTotal = this.formatPlainAmount(ctx.totalAmount);
    const plainPaid = this.formatPlainAmount(ctx.isFullyPaid ? ctx.totalAmount : ctx.advancePaid);
    const plainBalance = this.formatPlainAmount(ctx.balanceDue);

    if (this.isAmazonTemplateStyle()) {
      if (event === 'ORDER_CREATED') {
        const orderedAmazon9 = [
          ctx.businessName,
          ctx.customerName,
          ctx.orderNumber,
          String(ctx.totalPieces),
          plainTotal,
          this.formatPlainAmount(ctx.advancePaid),
          plainBalance,
          ctx.expectedDeliveryStr,
          ctx.isExpress ? 'Express Priority' : 'Standard',
          ctx.businessName,
        ];
        return orderedAmazon9.slice(0, paramCount).map((v) => this.sanitizeMetaParam(v));
      }

      if (event === 'ORDER_READY') {
        const orderedAmazon4 = [
          ctx.customerName,
          ctx.orderNumber,
          ctx.businessName,
          plainBalance,
        ];
        return orderedAmazon4.slice(0, paramCount).map((v) => this.sanitizeMetaParam(v));
      }

      const paymentDisplay = ctx.isFullyPaid
        ? `PAID (${ctx.totalFormatted}${ctx.paymentModeLabel ? ` via ${ctx.paymentModeLabel}` : ''})`
        : `${ctx.paymentStatusLabel} (Due: ${ctx.balanceFormatted})`;
      const orderedAmazon5 = [
        ctx.businessName,
        ctx.customerName,
        ctx.orderNumber,
        ctx.deliveredDateStr,
        paymentDisplay,
      ];
      return orderedAmazon5.slice(0, paramCount).map((v) => this.sanitizeMetaParam(v));
    }

    if (event === 'ORDER_CREATED') {
      const ordered5 = [
        ctx.customerName,
        ctx.orderNumber,
        ctx.businessName,
        itemsSummary,
        plainPaid,
      ];
      return ordered5.slice(0, paramCount).map((v) => this.sanitizeMetaParam(v));
    }

    if (event === 'ORDER_READY') {
      const ordered5 = [
        ctx.customerName,
        ctx.orderNumber,
        ctx.businessName,
        itemsSummary,
        plainBalance,
      ];
      return ordered5.slice(0, paramCount).map((v) => this.sanitizeMetaParam(v));
    }

    const ordered5 = [
      ctx.customerName,
      ctx.orderNumber,
      ctx.businessName,
      itemsSummary,
      plainPaid,
    ];
    return ordered5.slice(0, paramCount).map((v) => this.sanitizeMetaParam(v));
  }

  private async postTemplateMessage(params: {
    endpoint: string;
    accessToken: string;
    toPhone: string;
    templateName: string;
    languageCode: string;
    bodyParams: string[];
    headerComponents?: Array<Record<string, any>>;
    buttonComponents?: Array<Record<string, any>>;
  }): Promise<{ ok: boolean; status: number; data: any }> {
    const templatePayload: Record<string, any> = {
      name: params.templateName,
      language: { code: params.languageCode },
    };

    const components: Array<Record<string, any>> = [];
    if (
      params.templateName !== 'hello_world' &&
      Array.isArray(params.headerComponents) &&
      params.headerComponents.length > 0
    ) {
      components.push(...params.headerComponents);
    }
    if (params.templateName !== 'hello_world' && params.bodyParams.length > 0) {
      components.push({
        type: 'body',
        parameters: params.bodyParams.map((text) => ({
          type: 'text',
          text: this.sanitizeMetaParam(text),
        })),
      });
    }
    if (
      params.templateName !== 'hello_world' &&
      Array.isArray(params.buttonComponents) &&
      params.buttonComponents.length > 0
    ) {
      components.push(...params.buttonComponents);
    }
    if (components.length > 0) {
      templatePayload.components = components;
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10000);
    try {
      const response = await fetch(params.endpoint, {
        signal: controller.signal,
        method: 'POST',
        headers: {
          Authorization: `Bearer ${params.accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          messaging_product: 'whatsapp',
          recipient_type: 'individual',
          to: params.toPhone,
          type: 'template',
          template: templatePayload,
        }),
      });

      const data = await response.json().catch(() => ({}));
      return { ok: response.ok, status: response.status, data };
    } finally {
      clearTimeout(timer);
    }
  }

  private async postTextMessage(params: {
    endpoint: string;
    accessToken: string;
    toPhone: string;
    body: string;
  }): Promise<{ ok: boolean; status: number; data: any }> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10000);
    try {
      const response = await fetch(params.endpoint, {
        signal: controller.signal,
        method: 'POST',
        headers: {
          Authorization: `Bearer ${params.accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          messaging_product: 'whatsapp',
          recipient_type: 'individual',
          to: params.toPhone,
          type: 'text',
          text: {
            preview_url: true,
            body: params.body,
          },
        }),
      });

      const data = await response.json().catch(() => ({}));
      return { ok: response.ok, status: response.status, data };
    } finally {
      clearTimeout(timer);
    }
  }

  async sendOrderNotification(
    tenantId: string,
    orderId: string,
    event: OrderWaEvent,
    prefetchedOrOptions?: {
      tenant?: any;
      order?: any;
      prefetched?: { tenant?: any; order?: any };
      allowDuplicate?: boolean;
    },
  ): Promise<SendOrderNotificationResult> {
    const allowDuplicate = Boolean(prefetchedOrOptions?.allowDuplicate);
    const prefetched = prefetchedOrOptions?.prefetched ?? prefetchedOrOptions;
    const preTenant = prefetched?.tenant;
    const preOrder =
      prefetched?.order && prefetched.order.customer && Array.isArray(prefetched.order.items)
        ? prefetched.order
        : null;
    const [tenant, order] = await Promise.all([
      preTenant
        ? Promise.resolve(preTenant)
        : this.prisma.tenant.findUnique({ where: { id: tenantId } }),
      preOrder
        ? Promise.resolve(preOrder)
        : this.prisma.order.findUnique({
            where: { id: orderId },
            include: {
              items: { include: { service: true } },
              customer: true,
            },
          }),
    ]);

    if (!tenant || !order || !order.customer) {
      return { sent: false, status: 'SKIPPED_MISSING_ENTITY' };
    }

    if (!this.isTenantSubscriptionActive(tenant)) {
      this.logger.warn(
        `Skipping WhatsApp for ${order.orderNumber}: store ${tenant.storeCode} subscription is inactive/expired`,
      );
      await this.prisma.whatsAppLog.create({
        data: {
          tenantId,
          orderId: order.id,
          customerPhone: this.normalizeIndianPhone(order.customer.phone) || order.customer.phone,
          templateName: event.toLowerCase(),
          status: 'SKIPPED_SUBSCRIPTION_EXPIRED',
          errorMessage: 'Store trial or subscription period expired',
        } as any,
      });
      return {
        sent: false,
        status: 'SKIPPED_SUBSCRIPTION_EXPIRED',
        errorMessage: 'Store trial or subscription period expired',
      };
    }

    const ctx = this.buildOrderContext(tenant, order);
    const formattedMessage = this.renderMessageForEvent(tenant, order, event);
    const isOwnerOnlyEvent = event === 'PAYMENT_SUCCESSFUL';
    const effectiveAllowDuplicate = allowDuplicate || isOwnerOnlyEvent;

    const createdTemplate =
      process.env.META_WA_TEMPLATE_ORDER_CREATED?.trim() || 'vastradesk_order_confirmed';
    const readyTemplate =
      process.env.META_WA_TEMPLATE_ORDER_READY?.trim() || 'vastradesk_order_ready';
    const deliveredTemplate =
      process.env.META_WA_TEMPLATE_ORDER_DELIVERED?.trim() || 'vastradesk_order_delivered';
    const deliveredProTemplate =
      process.env.META_WA_TEMPLATE_ORDER_DELIVERED_PRO?.trim() || '';
    const paymentSuccessTemplate =
      process.env.META_WA_TEMPLATE_PAYMENT_SUCCESSFUL?.trim() || 'payment_successful';
    const useDeliveredProTemplate =
      event === 'ORDER_DELIVERED' &&
      ctx.isProFeedbackActive &&
      Boolean(ctx.feedbackToken) &&
      Boolean(deliveredProTemplate);

    let templateName =
      event === 'ORDER_CREATED'
        ? createdTemplate
        : event === 'ORDER_READY'
          ? readyTemplate
          : event === 'PAYMENT_SUCCESSFUL'
            ? paymentSuccessTemplate
            : useDeliveredProTemplate
              ? deliveredProTemplate
              : deliveredTemplate;
    let languageCode = process.env.META_TEMPLATE_LANG?.trim() || 'en_US';

    const toPhone = isOwnerOnlyEvent
      ? this.resolveStoreOwnerPhone(tenant)
      : this.normalizeIndianPhone(order.customer.phone);
    if (toPhone.length < 12) {
      this.logger.warn(
        isOwnerOnlyEvent
          ? `Skipping owner WhatsApp for ${order.orderNumber}: no valid store owner phone (tenantId=${tenantId})`
          : `Skipping WhatsApp for invalid phone "${order.customer.phone}"`,
      );
      await this.prisma.whatsAppLog.create({
        data: {
          tenantId,
          orderId: order.id,
          customerPhone: this.normalizeIndianPhone(order.customer.phone) || order.customer.phone,
          templateName,
          status: 'SKIPPED_INVALID_PHONE',
          errorMessage: isOwnerOnlyEvent
            ? `Missing valid store owner phone for tenant ${tenantId}`
            : `Invalid customer phone ${order.customer.phone}`,
        } as any,
      });
      return { sent: false, status: 'SKIPPED_INVALID_PHONE', formattedMessage };
    }

    if (!effectiveAllowDuplicate) {
      const existingSent = await this.prisma.whatsAppLog.findFirst({
        where: {
          tenantId,
          orderId: order.id,
          customerPhone: toPhone,
          templateName:
            event === 'ORDER_DELIVERED'
              ? { in: [deliveredTemplate, deliveredProTemplate].filter(Boolean) }
              : templateName,
          status: { in: ['SENT', 'DELIVERED', 'READ'] },
        },
        select: { id: true },
      });
      if (existingSent) {
        this.logger.log(
          `Skipping duplicate WhatsApp [${event}] for ${order.orderNumber} (already sent)`,
        );
        return { sent: false, status: 'SKIPPED_DUPLICATE', formattedMessage };
      }
    }

    const quotaResult = await consumeWhatsAppQuota(this.prisma, tenantId, 1);
    if (!quotaResult.allowed) {
      const exhaustedMsg =
        quotaResult.message ||
        'WhatsApp quota exhausted. Purchase a WhatsApp Quota Add-On pack to send customer alerts.';
      this.logger.warn(
        `Store ${tenant.storeCode} has 0 WhatsApp quota left; blocking ${event} alert for ${order.orderNumber}`,
      );
      await this.prisma.whatsAppLog.create({
        data: {
          tenantId,
          orderId: order.id,
          customerPhone: toPhone,
          templateName,
          status: 'SKIPPED_QUOTA',
          errorMessage: exhaustedMsg,
        } as any,
      });
      return {
        sent: false,
        status: 'SKIPPED_QUOTA',
        quotaExceeded: true,
        quota: quotaResult.quota,
        errorMessage: exhaustedMsg,
        formattedMessage,
      };
    }

    runtimeCache.invalidateTenant(tenantId);

    const useHelloWorld =
      String(process.env.META_USE_HELLO_WORLD_TEMPLATE || '').trim().toLowerCase() === 'true';
    const allowHelloWorldFallback =
      String(process.env.META_WA_FALLBACK_HELLO_WORLD || 'false').trim().toLowerCase() === 'true';
    const sendMode = String(process.env.META_WA_SEND_MODE || 'template').trim().toLowerCase();

    let bodyParams: string[] = [];
    let headerComponents: Array<Record<string, any>> = [];
    let buttonComponents: Array<Record<string, any>> = [];

    if (useHelloWorld) {
      templateName = 'hello_world';
      languageCode = 'en_US';
    } else {
      const isAmazon = this.isAmazonTemplateStyle();
      const defaultParamCount =
        event === 'ORDER_CREATED'
          ? isAmazon
            ? 9
            : 5
          : event === 'ORDER_READY'
            ? isAmazon
              ? 4
              : 5
            : event === 'PAYMENT_SUCCESSFUL'
              ? 4
              : 5;
      const targetParamCount = this.getConfiguredParamCount(event, defaultParamCount);
      bodyParams = this.buildTemplateParams(ctx, event, targetParamCount);
      headerComponents = this.buildHeaderComponents();
      buttonComponents = this.buildButtonComponents(ctx, event, useDeliveredProTemplate);
    }

    const mockMode =
      process.env.WHATSAPP_MOCK === 'true' || process.env.WHATSAPP_ENABLED === 'false';
    const phoneNumberId = process.env.META_PHONE_NUMBER_ID?.trim();
    const accessToken = process.env.META_ACCESS_TOKEN?.trim();
    const graphVersion = process.env.META_GRAPH_VERSION?.trim() || 'v26.0';

    if (mockMode || !phoneNumberId || !accessToken) {
      const reasonStatus = mockMode ? 'SKIPPED_MOCK' : 'SKIPPED_NO_CREDENTIALS';
      this.logger.warn(
        `[WA ${reasonStatus}] -> ${toPhone} | ${templateName}\n${formattedMessage}`,
      );
      await this.prisma.whatsAppLog.create({
        data: {
          tenantId,
          orderId: order.id,
          customerPhone: toPhone,
          templateName,
          status: reasonStatus,
        } as any,
      });
      return {
        sent: false,
        status: reasonStatus,
        quota: quotaResult.quota,
        formattedMessage,
      };
    }

    const endpoint = `https://graph.facebook.com/${graphVersion}/${phoneNumberId}/messages`;

    let result: { ok: boolean; status: number; data: any };

    const lastInboundTs = this.inboundSessions.get(toPhone) || 0;
    const hasActive24hWindow = Date.now() - lastInboundTs < 23.5 * 3600 * 1000;
    const preferTextMessage = sendMode === 'text' && hasActive24hWindow && !useHelloWorld;

    try {
      if (preferTextMessage) {
        result = await this.postTextMessage({
          endpoint,
          accessToken,
          toPhone,
          body: formattedMessage,
        });
        if (!result.ok) {
          this.logger.warn(
            `Session text send returned HTTP ${result.status} for ${order.orderNumber}; falling back to template "${templateName}".`,
          );
          result = await this.postTemplateMessage({
            endpoint,
            accessToken,
            toPhone,
            templateName,
            languageCode,
            bodyParams,
            headerComponents,
            buttonComponents,
          });
        }
      } else {
        result = await this.postTemplateMessage({
          endpoint,
          accessToken,
          toPhone,
          templateName,
          languageCode,
          bodyParams,
          headerComponents,
          buttonComponents,
        });
      }
    } catch (networkErr: any) {
      const errMsg = networkErr?.message || 'Network error calling Meta Cloud API';
      this.logger.error(`WhatsApp request error for ${order.orderNumber}: ${errMsg}`);
      await this.prisma.whatsAppLog.create({
        data: {
          tenantId,
          orderId: order.id,
          customerPhone: toPhone,
          templateName,
          status: 'FAILED',
          errorMessage: errMsg,
        } as any,
      });
      return {
        sent: false,
        status: 'FAILED',
        quota: quotaResult.quota,
        errorMessage: errMsg,
        formattedMessage,
      };
    }

    let metaErrorCode = Number(result.data?.error?.code || 0);
    if (!result.ok && metaErrorCode === 132000 && templateName !== 'hello_world') {
      const detailText = String(
        result.data?.error?.error_data?.details || result.data?.error?.message || '',
      );
      const match = detailText.match(/expected number of params \((\d+)\)/i);
      const expectedCount = match ? Number(match[1]) : 0;
      const retryButtons = /button/i.test(detailText) ? [] : buttonComponents;
      if (expectedCount > 0 || /button/i.test(detailText)) {
        const retryParams =
          expectedCount > 0
            ? this.buildTemplateParams(ctx, event, expectedCount)
            : bodyParams;
        this.logger.warn(
          `Template "${templateName}" expected ${expectedCount || 'adjusted'} params for ${order.orderNumber}; retrying with aligned details.`,
        );
        try {
          result = await this.postTemplateMessage({
            endpoint,
            accessToken,
            toPhone,
            templateName,
            languageCode,
            bodyParams: retryParams,
            headerComponents,
            buttonComponents: retryButtons,
          });
          metaErrorCode = Number(result.data?.error?.code || 0);
        } catch (retryErr: any) {
          this.logger.warn(`Packed parameter retry failed: ${retryErr?.message || retryErr}`);
        }
      }
    }

    if (
      !result.ok &&
      metaErrorCode === 132001 &&
      allowHelloWorldFallback &&
      templateName !== 'hello_world'
    ) {
      this.logger.warn(
        `Template "${templateName}" (${languageCode}) not found for ${order.orderNumber} (#132001). Trying fallback "hello_world" (en_US).`,
      );
      try {
        const fallbackResult = await this.postTemplateMessage({
          endpoint,
          accessToken,
          toPhone,
          templateName: 'hello_world',
          languageCode: 'en_US',
          bodyParams: [],
        });
        if (fallbackResult.ok) {
          templateName = 'hello_world';
          result = fallbackResult;
        }
      } catch (fallbackErr: any) {
        this.logger.warn(`Fallback hello_world send failed: ${fallbackErr?.message || fallbackErr}`);
      }
    }

    if (!result.ok) {
      const errMsg = result.data?.error?.message || `Meta Cloud API HTTP ${result.status}`;
      this.logger.error(`WhatsApp send failed for ${order.orderNumber}: ${errMsg}`);
      this.logger.error(`Meta error details: ${JSON.stringify(result.data?.error)}`);
      await this.prisma.whatsAppLog.create({
        data: {
          tenantId,
          orderId: order.id,
          customerPhone: toPhone,
          templateName,
          status: 'FAILED',
          errorMessage: errMsg,
        } as any,
      });
      return {
        sent: false,
        status: 'FAILED',
        quota: quotaResult.quota,
        errorMessage: errMsg,
        formattedMessage,
      };
    }

    const providerMessageId = result.data?.messages?.[0]?.id || null;
    await this.prisma.whatsAppLog.create({
      data: {
        tenantId,
        orderId: order.id,
        customerPhone: toPhone,
        templateName,
        status: 'SENT',
        providerMessageId,
      } as any,
    });

    this.logger.log(
      `WhatsApp [${templateName}] sent to ${toPhone} for ${order.orderNumber} (wamid: ${providerMessageId})`,
    );
    return {
      sent: true,
      status: 'SENT',
      quota: quotaResult.quota,
      providerMessageId,
      formattedMessage,
    };
  }

  async handleWebhookStatusUpdate(payload: any): Promise<void> {
    const entries = payload?.entry || [];
    for (const entry of entries) {
      for (const change of entry?.changes || []) {
        const inboundMessages = change?.value?.messages || [];
        for (const msg of inboundMessages) {
          const fromPhone = this.normalizeIndianPhone(String(msg?.from || ''));
          if (fromPhone.length >= 12) {
            this.inboundSessions.set(fromPhone, Date.now());
          }
        }
        const statuses = change?.value?.statuses || [];
        for (const item of statuses) {
          const wamid = item?.id;
          const nextStatus = String(item?.status || '').toUpperCase();
          const errObj = item?.errors?.[0];
          const errCode = errObj?.code ? `[#${errObj.code}] ` : '';
          const errMsgCore = errObj?.title || errObj?.message || '';
          const errDetail = errObj?.error_data?.details ? ` (${errObj.error_data.details})` : '';
          const errTitle = errMsgCore ? `${errCode}${errMsgCore}${errDetail}` : null;
          if (!wamid || !nextStatus) continue;

          await this.prisma.whatsAppLog.updateMany({
            where: { providerMessageId: wamid } as any,
            data: {
              status: nextStatus,
              ...(errTitle ? { errorMessage: errTitle } : {}),
            } as any,
          });
        }
      }
    }
  }
}