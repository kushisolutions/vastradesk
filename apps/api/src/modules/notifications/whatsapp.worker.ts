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
          parameters: params.bodyParams.map((text) => ({ type: 'text', text })),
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
        include: { items: true, customer: true },
      }),
    ]);

    if (!tenant || !order || !order.customer) {
      return { sent: false, status: 'SKIPPED_MISSING_ENTITY' };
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

    if (sentThisMonth >= tenant.waQuotaMonthly) {
      this.logger.warn(
        `Store ${tenant.storeCode} reached monthly WhatsApp quota (${tenant.waQuotaMonthly})`,
      );
      await this.prisma.whatsAppLog.create({
        data: {
          tenantId,
          orderId: order.id,
          customerPhone: toPhone,
          templateName: event.toLowerCase(),
          status: 'SKIPPED_QUOTA',
          errorMessage: `Monthly quota (${tenant.waQuotaMonthly}) reached`,
        } as any,
      });
      return {
        sent: false,
        status: 'SKIPPED_QUOTA',
        errorMessage: `Monthly quota (${tenant.waQuotaMonthly}) reached`,
      };
    }

    // 2. Build Meta Utility template name & parameters
    // hello_world only works from Meta's public test numbers, never from a production number.
    const useHelloWorld =
      String(process.env.META_USE_HELLO_WORLD_TEMPLATE || '').trim().toLowerCase() === 'true';
    const allowHelloWorldFallback =
      String(process.env.META_WA_FALLBACK_HELLO_WORLD || 'false').trim().toLowerCase() === 'true';

    const totalPieces = order.items.reduce((sum, item) => sum + item.quantity, 0);
    const deliveryDateStr = this.formatDate(order.expectedDeliveryAt);
    const deliveredDateStr = this.formatDate(new Date());

    // Approved templates on Meta (en_US):
    //   vastradesk_order_confirmed (6 vars): name, order no., store, items, total (Rs), delivery date
    //   vastradesk_order_ready     (4 vars): name, order no., store, collect-by
    //   vastradesk_order_delivered (4 vars): name, order no., store, delivered date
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
        String(totalPieces),
        String(order.totalAmount),
        deliveryDateStr,
      ];
      bodyParams = fullParams.slice(0, this.getConfiguredParamCount('ORDER_CREATED', 6));
    } else if (event === 'ORDER_READY') {
      templateName = readyTemplate;
      const fullParams = [
        order.customer.name,
        order.orderNumber,
        tenant.name,
        deliveryDateStr,
      ];
      bodyParams = fullParams.slice(0, this.getConfiguredParamCount('ORDER_READY', 4));
    } else {
      templateName = deliveredTemplate;
      const fullParams = [
        order.customer.name,
        order.orderNumber,
        tenant.name,
        deliveredDateStr,
      ];
      bodyParams = fullParams.slice(0, this.getConfiguredParamCount('ORDER_DELIVERED', 4));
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

    const metaErrorCode = Number(result.data?.error?.code || 0);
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