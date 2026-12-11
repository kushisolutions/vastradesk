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

    // 2. Build Meta Utility template name & parameters (or hello_world when enabled)
    const useHelloWorld =
      String(process.env.META_USE_HELLO_WORLD_TEMPLATE || '').trim().toLowerCase() === 'true';

    const publicBase = (process.env.APP_PUBLIC_URL || 'https://vastradesk.co.in').replace(/\/$/, '');
    const trackUrl = `${publicBase}/track/${order.publicToken}`;
    const dueAmount = Math.max(0, Number(order.totalAmount) - Number(order.paidAmount));
    const totalPieces = order.items.reduce((sum, item) => sum + item.quantity, 0);
    const deliveryDateStr = new Date(order.expectedDeliveryAt).toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });

    let templateName = 'vastradesk_order_created';
    let languageCode = process.env.META_TEMPLATE_LANG?.trim() || 'en_US';
    let bodyParams: string[] = [];

    if (useHelloWorld) {
      templateName = 'hello_world';
      languageCode = 'en_US';
      bodyParams = [];
    } else if (event === 'ORDER_CREATED') {
      templateName = 'vastradesk_order_created';
      bodyParams = [
        order.customer.name,
        order.orderNumber,
        tenant.name,
        String(totalPieces),
        String(order.totalAmount),
        deliveryDateStr,
        trackUrl,
      ];
    } else if (event === 'ORDER_READY') {
      templateName = 'vastradesk_order_ready';
      bodyParams = [
        order.customer.name,
        order.orderNumber,
        tenant.name,
        order.rackLocation || 'Main Counter',
        String(dueAmount),
        trackUrl,
      ];
    } else {
      templateName = 'vastradesk_order_delivered';
      bodyParams = [
        order.customer.name,
        order.orderNumber,
        tenant.name,
        String(order.paidAmount),
        trackUrl,
      ];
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
    const templatePayload: Record<string, any> = {
      name: templateName,
      language: { code: languageCode },
    };

    if (!useHelloWorld && bodyParams.length > 0) {
      templatePayload.components = [
        {
          type: 'body',
          parameters: bodyParams.map((text) => ({ type: 'text', text })),
        },
      ];
    }

    let response: Response;
    let data: any;

    try {
      response = await fetch(endpoint, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          messaging_product: 'whatsapp',
          recipient_type: 'individual',
          to: toPhone,
          type: 'template',
          template: templatePayload,
        }),
      });
      data = await response.json().catch(() => ({}));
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

    if (!response.ok) {
      const errMsg = data?.error?.message || `Meta Cloud API HTTP ${response.status}`;
      this.logger.error(`WhatsApp send failed for ${order.orderNumber}: ${errMsg}`);
      this.logger.error(`Meta error details: ${JSON.stringify(data?.error)}`);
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

    const providerMessageId = data?.messages?.[0]?.id || null;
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