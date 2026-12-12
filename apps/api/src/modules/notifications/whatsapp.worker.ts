import { Inject, Injectable, Logger, OnModuleInit, Optional } from '@nestjs/common';
import { PrismaService } from '../../common/prisma/prisma.service';
import { EVENT_BUS } from '../../common/events/event-bus.interface';

export type OrderWaEvent = 'ORDER_CREATED' | 'ORDER_READY' | 'ORDER_DELIVERED';

export interface OrderWaEventPayload {
  tenantId: string;
  orderId: string;
}

export interface SendOrderNotificationResult {
  sent: boolean;
  status: string;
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
  trackUrl: string;
  totalPieces: number;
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
  paymentSummaryLine: string;
  isExpress: boolean;
  priorityLabel: string;
  expectedDeliveryStr: string;
  deliveredDateStr: string;
  rackLocation: string;
  linksCompact: string;
}

const SEP = '──────────────';

@Injectable()
export class WhatsAppWorker implements OnModuleInit {
  private readonly logger = new Logger(WhatsAppWorker.name);
  private readonly inboundSessions = new Map<string, number>();

  constructor(
    private readonly prisma: PrismaService,
    @Optional() @Inject(EVENT_BUS) private readonly eventBus?: any,
  ) {}

  async onModuleInit() {
    if (this.eventBus && typeof this.eventBus.subscribe === 'function') {
      const events: OrderWaEvent[] = ['ORDER_CREATED', 'ORDER_READY', 'ORDER_DELIVERED'];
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
    }
    this.logger.log('WhatsAppWorker subscribed and ready for Meta Cloud API');
  }

  normalizeIndianPhone(raw: string): string {
    const digits = (raw || '').replace(/\D/g, '');
    if (digits.length === 10) return `91${digits}`;
    if (digits.length === 11 && digits.startsWith('0')) return `91${digits.slice(1)}`;
    return digits;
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
    const rounded = Number((Number(amount) || 0).toFixed(2));
    const isWhole = Math.abs(rounded - Math.round(rounded)) < 0.005;
    return `₹${rounded.toLocaleString('en-IN', {
      minimumFractionDigits: isWhole ? 0 : 2,
      maximumFractionDigits: isWhole ? 0 : 2,
    })}`;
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
    const publicBase = (process.env.APP_PUBLIC_URL || 'http://localhost:5173')
      .trim()
      .replace(/\/$/, '');
    const trackUrl = `${publicBase}/track/${order.publicToken}`;

    const businessName = String(tenant?.name || 'Laundry Store').trim();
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

    const addNote = (rawNote?: string | null) => {
      const clean = String(rawNote || '').trim();
      if (!clean) return;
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

      itemLines.push(
        `• *${qty}x ${garmentName}*${serviceName ? ` — ${serviceName}` : ''}`,
      );
      itemCompactParts.push(
        `${qty}x ${garmentName}${serviceName ? ` (${serviceName})` : ''}`,
      );

      const rawItemNotes = String(item?.itemNotes || '').trim();
      if (rawItemNotes.includes('—')) {
        addNote(rawItemNotes.split('—').slice(1).join('—').trim());
      } else if (rawItemNotes && !rawItemNotes.includes('·')) {
        addNote(rawItemNotes);
      }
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
      itemListCompactRaw.length > 180
        ? `${itemListCompactRaw.slice(0, 177)}...`
        : itemListCompactRaw;

    const totalAmount = Math.max(0, Number(order?.totalAmount || 0));
    const advancePaid = Math.max(0, Number(order?.paidAmount || 0));
    const balanceDue = Math.max(0, Number((totalAmount - advancePaid).toFixed(2)));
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
        : 'PENDING';

    let paymentSummaryLine: string;
    if (isFullyPaid && totalAmount > 0) {
      paymentSummaryLine = `*Total:* ${totalFormatted} • *Paid:* ${advanceFormatted}${
        paymentModeLabel ? ` (${paymentModeLabel})` : ''
      } • *Status:* *PAID*`;
    } else if (isPartiallyPaid) {
      paymentSummaryLine = `*Total:* ${totalFormatted} • *Advance:* ${advanceFormatted}${
        paymentModeLabel ? ` (${paymentModeLabel})` : ''
      } • *Balance Due:* *${balanceFormatted}*`;
    } else {
      paymentSummaryLine = `*Total:* ${totalFormatted} • *Advance:* ₹0 • *Balance Due:* *${balanceFormatted}*`;
    }

    const isExpress =
      Boolean(order?.expressDelivery) || Number(order?.expressFee || 0) > 0;
    const priorityLabel = isExpress ? 'Express Priority ⚡' : 'Standard Care';
    const expectedDeliveryStr = this.formatDate(order?.expectedDeliveryAt);
    const deliveredDateStr = this.formatDate(order?.deliveredAt || new Date());
    const rackLocation = String(order?.rackLocation || '').trim();

    const hasNotes = notesList.length > 0;
    const notesSummary = hasNotes ? notesList.join(', ') : 'None';
    const hasPhotos = photoUrls.length > 0;
    const photoLinksCompact = hasPhotos ? photoUrls.slice(0, 3).join(', ') : '';
    const linksCompact = hasPhotos
      ? `Receipt: ${trackUrl} | Photos: ${photoLinksCompact}`
      : `Receipt: ${trackUrl}`;

    return {
      businessName,
      storePhone,
      storeAddress,
      customerName,
      orderNumber,
      trackUrl,
      totalPieces,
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
      paymentSummaryLine,
      isExpress,
      priorityLabel,
      expectedDeliveryStr,
      deliveredDateStr,
      rackLocation,
      linksCompact,
    };
  }

  private isTenantSubscriptionActive(tenant: any): boolean {
    if (!tenant) return false;
    const nowMs = Date.now();
    const tier = String(tenant.planTier || 'TRIAL').toUpperCase();
    const subStatus = String(
      tenant.subscriptionStatus || (tier === 'TRIAL' ? 'TRIALING' : 'ACTIVE'),
    ).toUpperCase();

    if (subStatus === 'EXPIRED' || subStatus === 'SUSPENDED') return false;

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

  /**
   * Template 1: ORDER RECEIVED
   */
  composeOrderReceivedMessage(ctx: OrderNotificationContext): string {
    const lines: string[] = [
      `✨ *ORDER CONFIRMED — ${ctx.businessName}*`,
      SEP,
      `Hello *${ctx.customerName}*, thank you for choosing us! We have received your laundry order.`,
      `🧾 *Order ID:* *${ctx.orderNumber}*`,
      `⚡ *Service Priority:* *${ctx.priorityLabel}*`,
      `📅 *Expected Delivery:* *${ctx.expectedDeliveryStr}*`,
      '',
      `👕 *Garments (${ctx.totalPieces} ${ctx.totalPieces === 1 ? 'pc' : 'pcs'}):*`,
      ...ctx.itemLines,
    ];

    if (ctx.hasNotes) {
      lines.push(`📝 *Special Instructions:* ${ctx.notesSummary}`);
    }

    lines.push(
      SEP,
      `💳 *Payment Summary*`,
      `• *Total Amount:* ${ctx.totalFormatted}`,
      `• *Advance Paid:* ${ctx.advanceFormatted}${ctx.paymentModeLabel ? ` (${ctx.paymentModeLabel})` : ''}`,
      `• *Remaining Balance:* *${ctx.balanceFormatted}*${ctx.isFullyPaid ? ' (*PAID*)' : ''}`,
      SEP,
      `🔗 *Receipt:* ${ctx.trackUrl}`,
    );

    if (ctx.hasPhotos) {
      lines.push(`📸 *Order Photos:* ${ctx.photoLinksCompact}`);
    }

    lines.push(`We appreciate your trust in *${ctx.businessName}*. 🙏`);
    return lines.join('\n');
  }

  /**
   * Template 2: READY FOR PICKUP
   */
  composeReadyForPickupMessage(ctx: OrderNotificationContext): string {
    const lines: string[] = [
      `✅ *READY FOR PICKUP — ${ctx.businessName}*`,
      SEP,
      `Hello *${ctx.customerName}*, your *${ctx.totalPieces} ${ctx.totalPieces === 1 ? 'garment' : 'garments'}* ${ctx.totalPieces === 1 ? 'is' : 'are'} cleaned, pressed, and ready for pickup.`,
      `🧾 *Order ID:* *${ctx.orderNumber}*`,
      `📦 *Status:* *Ready for Pickup*${ctx.rackLocation ? ` · Rack *${ctx.rackLocation}*` : ''}`,
      SEP,
      `💳 *Payment Summary*`,
      `• *Total Amount:* ${ctx.totalFormatted}`,
      `• *Advance Paid:* ${ctx.advanceFormatted}${ctx.paymentModeLabel ? ` (${ctx.paymentModeLabel})` : ''}`,
      `• *Remaining Balance:* *${ctx.balanceFormatted}*${ctx.isFullyPaid ? ' (*PAID*)' : ''}`,
      SEP,
    ];

    if (ctx.storeAddress) {
      lines.push(`📍 *Store Pickup Address:* ${ctx.storeAddress}`);
    }
    if (ctx.storePhone) {
      lines.push(`📞 *Contact:* ${ctx.storePhone}`);
    }
    lines.push(`🔗 *Receipt:* ${ctx.trackUrl}`);
    if (ctx.hasPhotos) {
      lines.push(`📸 *Order Photos:* ${ctx.photoLinksCompact}`);
    }

    lines.push(`Please show your *Order ID* at the counter while collecting. 😊`);
    return lines.join('\n');
  }

  /**
   * Template 3: ORDER DELIVERED
   */
  composeOrderDeliveredMessage(ctx: OrderNotificationContext): string {
    const paidLabel =
      ctx.advancePaid > 0 && ctx.paymentModeLabel
        ? `${ctx.advanceFormatted} (${ctx.paymentModeLabel})`
        : ctx.advanceFormatted;

    const lines: string[] = [
      `🎉 *ORDER DELIVERED — ${ctx.businessName}*`,
      SEP,
      `Hello *${ctx.customerName}*, your order of *${ctx.totalPieces} ${ctx.totalPieces === 1 ? 'garment' : 'garments'}* has been delivered.`,
      `🧾 *Order ID:* *${ctx.orderNumber}*`,
      `🚚 *Status:* *Delivered* (${ctx.deliveredDateStr})`,
      SEP,
      `💳 *Payment Details*`,
      `• *Total Amount:* ${ctx.totalFormatted}`,
      `• *Advance / Paid:* ${paidLabel}`,
      `• *Remaining Payment:* *${ctx.balanceFormatted}*`,
      `• *Payment Status:* *${ctx.paymentStatusLabel}*`,
      SEP,
      `🔗 *Digital Receipt:* ${ctx.trackUrl}`,
      `⭐ Thank you for choosing *${ctx.businessName}*! Let us know how our service was. 🙏`,
    ];

    return lines.join('\n');
  }

  renderMessageForEvent(tenant: any, order: any, event: OrderWaEvent): string {
    const ctx = this.buildOrderContext(tenant, order);
    if (event === 'ORDER_CREATED') return this.composeOrderReceivedMessage(ctx);
    if (event === 'ORDER_READY') return this.composeReadyForPickupMessage(ctx);
    return this.composeOrderDeliveredMessage(ctx);
  }

  private formatNumericAmount(amount: number): string {
    const rounded = Number((Number(amount) || 0).toFixed(2));
    const isWhole = Math.abs(rounded - Math.round(rounded)) < 0.005;
    return rounded.toLocaleString('en-IN', {
      minimumFractionDigits: isWhole ? 0 : 2,
      maximumFractionDigits: isWhole ? 0 : 2,
    });
  }

  private buildTemplateParams(
    ctx: OrderNotificationContext,
    event: OrderWaEvent,
    paramCount: number,
  ): string[] {
    if (event === 'ORDER_CREATED') {
      if (paramCount === 6) {
        // Meta template: "Hello {{1}}, your order {{2}} at {{3}} ({{4}}, Total: ₹{{5}}) is confirmed. Expected delivery: {{6}}. Thank you for choosing us 🙂"
        const itemsAndNotes = [
          `*${ctx.totalPieces} pcs*: ${ctx.itemListCompact}`,
          ctx.hasNotes ? `*Notes:* ${ctx.notesSummary}` : '',
        ]
          .filter(Boolean)
          .join(' • ');

        const totalNumeric = this.formatNumericAmount(ctx.totalAmount);
        let paymentForSlot5: string;
        if (ctx.isFullyPaid && ctx.totalAmount > 0) {
          paymentForSlot5 = `${totalNumeric} (*PAID*${ctx.paymentModeLabel ? ` · ${ctx.paymentModeLabel}` : ''})`;
        } else if (ctx.isPartiallyPaid) {
          paymentForSlot5 = `${totalNumeric} • *Advance:* ${ctx.advanceFormatted}${ctx.paymentModeLabel ? ` (${ctx.paymentModeLabel})` : ''} • *Balance Due:* *${ctx.balanceFormatted}*`;
        } else {
          paymentForSlot5 = `${totalNumeric} • *Advance:* ₹0 • *Balance Due:* *${ctx.balanceFormatted}*`;
        }

        const deliveryAndLinks = [
          `*${ctx.expectedDeliveryStr}* (${ctx.priorityLabel})`,
          ctx.linksCompact,
        ]
          .filter(Boolean)
          .join(' • ');

        return [
          ctx.customerName,
          ctx.orderNumber,
          ctx.businessName,
          itemsAndNotes,
          paymentForSlot5,
          deliveryAndLinks,
        ].map((v) => this.sanitizeMetaParam(v));
      }

      const fullParams = [
        ctx.customerName,
        ctx.orderNumber,
        ctx.businessName,
        `${ctx.totalPieces} pcs`,
        ctx.itemListCompact,
        ctx.notesSummary,
        ctx.paymentSummaryLine,
        `${ctx.expectedDeliveryStr} (${ctx.priorityLabel})`,
        ctx.linksCompact,
      ];
      return fullParams.slice(0, paramCount).map((v) => this.sanitizeMetaParam(v));
    }

    if (event === 'ORDER_READY') {
      if (paramCount === 4) {
        const readyPacked = [
          `*Ready for Pickup* (${ctx.totalPieces} pcs${ctx.rackLocation ? ` · Rack *${ctx.rackLocation}*` : ''})`,
          `Total: ${ctx.totalFormatted} • Advance: ${ctx.advanceFormatted}${ctx.paymentModeLabel ? ` (${ctx.paymentModeLabel})` : ''} • *Balance Due:* *${ctx.balanceFormatted}*${ctx.isFullyPaid ? ' (*PAID*)' : ''}`,
          ctx.storeAddress ? `*Pickup:* ${ctx.storeAddress}` : '',
          ctx.storePhone ? `*Contact:* ${ctx.storePhone}` : '',
          ctx.linksCompact,
        ]
          .filter(Boolean)
          .join(' • ');

        return [
          ctx.customerName,
          ctx.orderNumber,
          ctx.businessName,
          readyPacked,
        ].map((v) => this.sanitizeMetaParam(v));
      }

      const rackAndStatus = `Ready for Pickup (${ctx.totalPieces} pcs)${
        ctx.rackLocation ? ` · Rack ${ctx.rackLocation}` : ''
      }`;
      const locationAndLinks = [
        ctx.storeAddress ? `Pickup: ${ctx.storeAddress}` : '',
        ctx.storePhone ? `Ph: ${ctx.storePhone}` : '',
        ctx.linksCompact,
      ]
        .filter(Boolean)
        .join(' • ');

      const fullParams = [
        ctx.customerName,
        ctx.orderNumber,
        ctx.businessName,
        rackAndStatus,
        ctx.paymentSummaryLine,
        ctx.notesSummary,
        locationAndLinks,
      ];
      return fullParams.slice(0, paramCount).map((v) => this.sanitizeMetaParam(v));
    }

    // ORDER_DELIVERED
    if (paramCount === 4) {
      const deliveredPacked = [
        `*Delivered* on ${ctx.deliveredDateStr} (${ctx.totalPieces} pcs)`,
        `Total: ${ctx.totalFormatted} • Paid: ${ctx.advanceFormatted}${ctx.paymentModeLabel ? ` (${ctx.paymentModeLabel})` : ''} • Balance: ${ctx.balanceFormatted} • *Status:* *${ctx.paymentStatusLabel}*`,
        `Receipt: ${ctx.trackUrl}`,
        'Thank you for choosing us! We value your feedback.',
      ]
        .filter(Boolean)
        .join(' • ');

      return [
        ctx.customerName,
        ctx.orderNumber,
        ctx.businessName,
        deliveredPacked,
      ].map((v) => this.sanitizeMetaParam(v));
    }

    const fullParams = [
      ctx.customerName,
      ctx.orderNumber,
      ctx.businessName,
      `${ctx.deliveredDateStr} (${ctx.totalPieces} pcs)`,
      `${ctx.paymentSummaryLine} (${ctx.paymentStatusLabel})`,
      ctx.trackUrl,
    ];
    return fullParams.slice(0, paramCount).map((v) => this.sanitizeMetaParam(v));
  }

  private async postTemplateMessage(params: {
    endpoint: string;
    accessToken: string;
    toPhone: string;
    templateName: string;
    languageCode: string;
    bodyParams: string[];
  }): Promise<{ ok: boolean; status: number; data: any }> {
    const templatePayload: Record<string, any> = {
      name: params.templateName,
      language: { code: params.languageCode },
    };

    if (params.templateName !== 'hello_world' && params.bodyParams.length > 0) {
      templatePayload.components = [
        {
          type: 'body',
          parameters: params.bodyParams.map((text) => ({
            type: 'text',
            text: this.sanitizeMetaParam(text),
          })),
        },
      ];
    }

    const response = await fetch(params.endpoint, {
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
  }

  private async postTextMessage(params: {
    endpoint: string;
    accessToken: string;
    toPhone: string;
    body: string;
  }): Promise<{ ok: boolean; status: number; data: any }> {
    const response = await fetch(params.endpoint, {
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
  }

  async sendOrderNotification(
    tenantId: string,
    orderId: string,
    event: OrderWaEvent,
  ): Promise<SendOrderNotificationResult> {
    const [tenant, order] = await Promise.all([
      this.prisma.tenant.findUnique({ where: { id: tenantId } }),
      this.prisma.order.findUnique({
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
    const formattedMessage =
      event === 'ORDER_CREATED'
        ? this.composeOrderReceivedMessage(ctx)
        : event === 'ORDER_READY'
          ? this.composeReadyForPickupMessage(ctx)
          : this.composeOrderDeliveredMessage(ctx);

    const toPhone = this.normalizeIndianPhone(order.customer.phone);
    if (toPhone.length < 12) {
      this.logger.warn(`Skipping WhatsApp for invalid phone "${order.customer.phone}"`);
      return { sent: false, status: 'SKIPPED_INVALID_PHONE', formattedMessage };
    }

    // 1. Check store's monthly WhatsApp quota
    const monthStart = new Date();
    monthStart.setDate(1);
    monthStart.setHours(0, 0, 0, 0);

    const sentThisMonth = await this.prisma.whatsAppLog.count({
      where: {
        tenantId,
        status: { in: ['SENT', 'DELIVERED', 'READ'] },
        createdAt: { gte: monthStart },
      },
    });

    const quotaLimit = Number((tenant as any).waQuotaMonthly ?? 150);
    if (sentThisMonth >= quotaLimit) {
      this.logger.warn(
        `Store ${tenant.storeCode} reached monthly WhatsApp quota (${quotaLimit})`,
      );
      await this.prisma.whatsAppLog.create({
        data: {
          tenantId,
          orderId: order.id,
          customerPhone: toPhone,
          templateName: event.toLowerCase(),
          status: 'SKIPPED_QUOTA',
          errorMessage: `Monthly quota (${quotaLimit}) reached`,
        } as any,
      });
      return {
        sent: false,
        status: 'SKIPPED_QUOTA',
        errorMessage: `Monthly quota (${quotaLimit}) reached`,
        formattedMessage,
      };
    }

    // 2. Determine template & parameter configuration
    const useHelloWorld =
      String(process.env.META_USE_HELLO_WORLD_TEMPLATE || '').trim().toLowerCase() === 'true';
    const allowHelloWorldFallback =
      String(process.env.META_WA_FALLBACK_HELLO_WORLD || 'false').trim().toLowerCase() === 'true';
    const sendMode = String(process.env.META_WA_SEND_MODE || 'template').trim().toLowerCase();

    const createdTemplate =
      process.env.META_WA_TEMPLATE_ORDER_CREATED?.trim() || 'vastradesk_order_confirmed';
    const readyTemplate =
      process.env.META_WA_TEMPLATE_ORDER_READY?.trim() || 'vastradesk_order_ready';
    const deliveredTemplate =
      process.env.META_WA_TEMPLATE_ORDER_DELIVERED?.trim() || 'vastradesk_order_delivered';

    let templateName =
      event === 'ORDER_CREATED'
        ? createdTemplate
        : event === 'ORDER_READY'
          ? readyTemplate
          : deliveredTemplate;
    let languageCode = process.env.META_TEMPLATE_LANG?.trim() || 'en_US';
    let bodyParams: string[] = [];

    if (useHelloWorld) {
      templateName = 'hello_world';
      languageCode = 'en_US';
    } else {
      const defaultParamCount = event === 'ORDER_CREATED' ? 9 : event === 'ORDER_READY' ? 7 : 6;
      const targetParamCount = this.getConfiguredParamCount(event, defaultParamCount);
      bodyParams = this.buildTemplateParams(ctx, event, targetParamCount);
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
      return { sent: false, status: reasonStatus, formattedMessage };
    }

    // 3. Call Meta WhatsApp Cloud API
    const endpoint = `https://graph.facebook.com/${graphVersion}/${phoneNumberId}/messages`;

    let result: { ok: boolean; status: number; data: any };

    const lastInboundTs = this.inboundSessions.get(toPhone) || 0;
    const hasActive24hWindow = Date.now() - lastInboundTs < 23.5 * 3600 * 1000;
    const preferTextMessage = (sendMode === 'text' || hasActive24hWindow) && !useHelloWorld;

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
      return { sent: false, status: 'FAILED', errorMessage: errMsg, formattedMessage };
    }

    let metaErrorCode = Number(result.data?.error?.code || 0);
    if (!result.ok && metaErrorCode === 132000 && templateName !== 'hello_world') {
      const detailText = String(
        result.data?.error?.error_data?.details || result.data?.error?.message || '',
      );
      const match = detailText.match(/expected number of params \((\d+)\)/i);
      const expectedCount = match ? Number(match[1]) : 0;
      if (expectedCount > 0) {
        const retryParams = this.buildTemplateParams(ctx, event, expectedCount);
        this.logger.warn(
          `Template "${templateName}" expected ${expectedCount} params for ${order.orderNumber}; retrying with packed details.`,
        );
        try {
          result = await this.postTemplateMessage({
            endpoint,
            accessToken,
            toPhone,
            templateName,
            languageCode,
            bodyParams: retryParams,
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
      return { sent: false, status: 'FAILED', errorMessage: errMsg, formattedMessage };
    }

    const providerMessageId = result.data?.messages?.[0]?.id || null;
    await Promise.all([
      this.prisma.whatsAppLog.create({
        data: {
          tenantId,
          orderId: order.id,
          customerPhone: toPhone,
          templateName,
          status: 'SENT',
          providerMessageId,
        } as any,
      }),
      this.prisma.tenant
        .update({
          where: { id: tenantId },
          data: { waUsedCurrent: { increment: 1 } } as any,
        })
        .catch(() => null),
    ]);

    this.logger.log(
      `WhatsApp [${templateName}] sent to ${toPhone} for ${order.orderNumber} (wamid: ${providerMessageId})`,
    );
    return { sent: true, status: 'SENT', providerMessageId, formattedMessage };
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
          const errTitle = item?.errors?.[0]?.title || item?.errors?.[0]?.message || null;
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