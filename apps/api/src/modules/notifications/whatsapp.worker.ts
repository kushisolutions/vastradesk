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
}

@Injectable()
export class WhatsAppWorker implements OnModuleInit {
  private readonly logger = new Logger(WhatsAppWorker.name);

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
    return date.toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  }

  private buildOrderDetails(order: any) {
    const items = Array.isArray(order?.items) ? order.items : [];
    let totalPieces = 0;
    const itemParts: string[] = [];
    const noteParts: string[] = [];

    for (const item of items) {
      const qty = Math.max(1, Number(item?.quantity || 1));
      totalPieces += qty;

      const rawNotes = String(item?.itemNotes || '').trim();
      const noteSegments = rawNotes
        ? rawNotes.split(' — ').map((s) => s.trim()).filter(Boolean)
        : [];
      const firstSegment = noteSegments[0] || '';
      const garmentLabel =
        item?.service?.itemName ||
        (firstSegment && !firstSegment.includes('·') ? firstSegment : '') ||
        firstSegment ||
        'Garment';
      const svcLabel = item?.service?.serviceType || '';

      itemParts.push(
        svcLabel && !garmentLabel.includes(svcLabel)
          ? `${qty}x ${garmentLabel} (${svcLabel})`
          : `${qty}x ${garmentLabel}`,
      );

      if (noteSegments.length > 1) {
        noteParts.push(noteSegments.slice(1).join(' · '));
      } else if (rawNotes && !rawNotes.includes('·')) {
        noteParts.push(rawNotes);
      }
    }

    const totalAmount = Number(order?.totalAmount ?? 0);
    const paidAmount = Number(order?.paidAmount ?? 0);
    const balanceDue = Math.max(0, Number((totalAmount - paidAmount).toFixed(2)));
    const modeLabel = String(order?.paymentMode || '').trim().toUpperCase();

    const paymentSummary =
      paidAmount >= totalAmount && totalAmount > 0
        ? `Total ₹${totalAmount} (Paid${modeLabel ? ` via ${modeLabel}` : ''})`
        : paidAmount > 0
          ? `Total ₹${totalAmount} · Advance ₹${paidAmount}${
              modeLabel ? ` (${modeLabel})` : ''
            } · Due ₹${balanceDue}`
          : `Total ₹${totalAmount} · Due ₹${balanceDue}`;

    const deliveryDateStr = this.formatDate(order?.expectedDeliveryAt);
    const hasExpress = Number(order?.expressFee || 0) > 0;
    const deliveryLabel = hasExpress
      ? `${deliveryDateStr} (Express)`
      : deliveryDateStr;

    const baseUrl = String(
      process.env.PUBLIC_APP_URL || process.env.FRONTEND_URL || 'https://vastradesk.co.in',
    )
      .trim()
      .replace(/\/+$/, '');
    const trackUrl = order?.publicToken ? `${baseUrl}/track/${order.publicToken}` : baseUrl;

    const hasNotes = noteParts.length > 0;
    const notesSummary = hasNotes ? Array.from(new Set(noteParts)).join('; ') : 'None';

    return {
      totalPieces: Math.max(totalPieces, items.length || 1),
      itemListText: itemParts.length > 0 ? itemParts.join(', ') : 'Garments',
      notesSummary,
      hasNotes,
      paymentSummary,
      deliveryDateStr,
      deliveryLabel,
      trackUrl,
      linksText: `Track: ${trackUrl}`,
      totalAmount,
      paidAmount,
      balanceDue,
      modeLabel,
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

    const toPhone = this.normalizeIndianPhone(order.customer.phone);
    if (toPhone.length < 12) {
      this.logger.warn(`Skipping WhatsApp for invalid phone "${order.customer.phone}"`);
      return { sent: false, status: 'SKIPPED_INVALID_PHONE' };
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
      };
    }

    // 2. Build Meta Utility template name & parameters
    const useHelloWorld =
      String(process.env.META_USE_HELLO_WORLD_TEMPLATE || '').trim().toLowerCase() === 'true';
    const allowHelloWorldFallback =
      String(process.env.META_WA_FALLBACK_HELLO_WORLD || 'false').trim().toLowerCase() === 'true';

    const details = this.buildOrderDetails(order);
    const deliveredDateStr = this.formatDate(new Date());

    // Meta Utility Templates (en_US):
    //   vastradesk_order_confirmed (9 vars):
    //     {{1}} customer name, {{2}} order #, {{3}} store, {{4}} pieces ("2 pcs"),
    //     {{5}} items list, {{6}} notes, {{7}} payment summary, {{8}} delivery date, {{9}} links
    //   vastradesk_order_ready (7 vars):
    //     {{1}} customer name, {{2}} order #, {{3}} store, {{4}} rack & expected date,
    //     {{5}} payment summary, {{6}} notes, {{7}} links
    //   vastradesk_order_delivered (6 vars):
    //     {{1}} customer name, {{2}} order #, {{3}} store, {{4}} delivered date,
    //     {{5}} payment summary, {{6}} receipt link
    const createdTemplate =
      process.env.META_WA_TEMPLATE_ORDER_CREATED?.trim() || 'vastradesk_order_confirmed';
    const readyTemplate =
      process.env.META_WA_TEMPLATE_ORDER_READY?.trim() || 'vastradesk_order_ready';
    const deliveredTemplate =
      process.env.META_WA_TEMPLATE_ORDER_DELIVERED?.trim() || 'vastradesk_order_delivered';

    let templateName = createdTemplate;
    let languageCode = process.env.META_TEMPLATE_LANG?.trim() || 'en_US';
    let bodyParams: string[] = [];

    if (useHelloWorld) {
      templateName = 'hello_world';
      languageCode = 'en_US';
      bodyParams = [];
    } else if (event === 'ORDER_CREATED') {
      templateName = createdTemplate;
      const fullParams = [
        order.customer.name,
        order.orderNumber,
        tenant.name,
        `${details.totalPieces} pcs`,
        details.itemListText,
        details.notesSummary,
        details.paymentSummary,
        details.deliveryLabel,
        details.linksText,
      ];
      bodyParams = fullParams
        .slice(0, this.getConfiguredParamCount('ORDER_CREATED', 9))
        .map((v) => this.sanitizeMetaParam(v));
    } else if (event === 'ORDER_READY') {
      templateName = readyTemplate;
      const rackAndDate = `${
        order.rackLocation ? `Rack ${order.rackLocation}` : 'Counter Pickup'
      } · Due: ${details.deliveryDateStr}`;
      const fullParams = [
        order.customer.name,
        order.orderNumber,
        tenant.name,
        rackAndDate,
        details.paymentSummary,
        details.notesSummary,
        details.linksText,
      ];
      bodyParams = fullParams
        .slice(0, this.getConfiguredParamCount('ORDER_READY', 7))
        .map((v) => this.sanitizeMetaParam(v));
    } else {
      templateName = deliveredTemplate;
      const paidSummary = `Paid ₹${details.paidAmount}${
        details.modeLabel ? ` (${details.modeLabel})` : ''
      } of ₹${details.totalAmount}`;
      const fullParams = [
        order.customer.name,
        order.orderNumber,
        tenant.name,
        deliveredDateStr,
        paidSummary,
        details.trackUrl,
      ];
      bodyParams = fullParams
        .slice(0, this.getConfiguredParamCount('ORDER_DELIVERED', 6))
        .map((v) => this.sanitizeMetaParam(v));
    }

    const mockMode =
      process.env.WHATSAPP_MOCK === 'true' || process.env.WHATSAPP_ENABLED === 'false';
    const phoneNumberId = process.env.META_PHONE_NUMBER_ID?.trim();
    const accessToken = process.env.META_ACCESS_TOKEN?.trim();
    const graphVersion = process.env.META_GRAPH_VERSION?.trim() || 'v26.0';

    if (mockMode || !phoneNumberId || !accessToken) {
      const reasonStatus = mockMode ? 'SKIPPED_MOCK' : 'SKIPPED_NO_CREDENTIALS';
      this.logger.warn(
        `[WA ${reasonStatus}] -> ${toPhone} | ${templateName} | ${bodyParams.join(' | ')}`,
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
      return { sent: false, status: reasonStatus };
    }

    // 3. Call Meta WhatsApp Cloud API
    const endpoint = `https://graph.facebook.com/${graphVersion}/${phoneNumberId}/messages`;

    let result: { ok: boolean; status: number; data: any };

    try {
      result = await this.postTemplateMessage({
        endpoint,
        accessToken,
        toPhone,
        templateName,
        languageCode,
        bodyParams,
      });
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
      return { sent: false, status: 'FAILED', errorMessage: errMsg };
    }

    let metaErrorCode = Number(result.data?.error?.code || 0);
    if (!result.ok && metaErrorCode === 132000 && templateName !== 'hello_world') {
      const detailText = String(
        result.data?.error?.error_data?.details || result.data?.error?.message || '',
      );
      const match = detailText.match(/expected number of params \((\d+)\)/i);
      const expectedCount = match ? Number(match[1]) : 0;
      if (expectedCount > 0) {
        let retryParams: string[] = [];
        if (event === 'ORDER_CREATED' && expectedCount === 6) {
          const itemAndNotes = [
            details.itemListText,
            details.hasNotes ? `Notes: ${details.notesSummary}` : '',
            `${details.totalPieces}`,
          ]
            .filter(Boolean)
            .join(' · ');

          const amountAndAdvance =
            details.paidAmount >= details.totalAmount && details.totalAmount > 0
              ? `${details.totalAmount} (Paid in Full${
                  details.modeLabel ? ` · ${details.modeLabel}` : ''
                })`
              : details.paidAmount > 0
                ? `${details.totalAmount} (Advance: ₹${details.paidAmount}${
                    details.modeLabel ? ` ${details.modeLabel}` : ''
                  } | Due: ₹${details.balanceDue})`
                : `${details.totalAmount} (Advance: ₹0 | Due: ₹${details.balanceDue})`;

          const deliveryAndLinks = `${details.deliveryLabel} · ${details.linksText}`;

          retryParams = [
            order.customer.name,
            order.orderNumber,
            tenant.name,
            itemAndNotes,
            amountAndAdvance,
            deliveryAndLinks,
          ];
        } else if (event === 'ORDER_READY' && expectedCount === 4) {
          const readyDetails = [
            order.rackLocation ? `Rack ${order.rackLocation}` : '',
            details.deliveryDateStr,
            details.paymentSummary,
            details.hasNotes ? `Notes: ${details.notesSummary}` : '',
            details.linksText,
          ]
            .filter(Boolean)
            .join(' · ');

          retryParams = [
            order.customer.name,
            order.orderNumber,
            tenant.name,
            readyDetails,
          ];
        } else if (event === 'ORDER_DELIVERED' && expectedCount === 4) {
          retryParams = [
            order.customer.name,
            order.orderNumber,
            tenant.name,
            `${deliveredDateStr} · Paid ₹${details.paidAmount}${
              details.modeLabel ? ` (${details.modeLabel})` : ''
            } · Receipt: ${details.trackUrl}`,
          ];
        } else if (bodyParams.length > expectedCount) {
          retryParams = [
            ...bodyParams.slice(0, expectedCount - 1),
            bodyParams.slice(expectedCount - 1).join(' · '),
          ];
        }

        if (retryParams.length === expectedCount) {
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
              bodyParams: retryParams.map((v) => this.sanitizeMetaParam(v)),
            });
            metaErrorCode = Number(result.data?.error?.code || 0);
          } catch (retryErr: any) {
            this.logger.warn(`Packed parameter retry failed: ${retryErr?.message || retryErr}`);
          }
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
      return { sent: false, status: 'FAILED', errorMessage: errMsg };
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
    return { sent: true, status: 'SENT', providerMessageId };
  }

  async handleWebhookStatusUpdate(payload: any): Promise<void> {
    const entries = payload?.entry || [];
    for (const entry of entries) {
      for (const change of entry?.changes || []) {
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