import { Inject, Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { PrismaService } from '../../common/prisma/prisma.service';
import { EVENT_BUS, IEventBus } from '../../common/events/event-bus.interface';

interface OrderEventPayload {
  tenantId: string;
  orderId: string;
  orderNumber: string;
  storeName: string;
  customerName: string;
  customerPhone: string;
  amountLabel: string;
  publicToken: string;
}

@Injectable()
export class WhatsAppWorker implements OnModuleInit {
  private readonly logger = new Logger(WhatsAppWorker.name);

  constructor(
    private readonly prisma: PrismaService,
    @Inject(EVENT_BUS) private readonly eventBus: IEventBus,
  ) {}

  async onModuleInit() {
    await this.eventBus.subscribe<OrderEventPayload>('ORDER_CREATED', (payload) =>
      this.sendTemplate(payload, 'order_received_receipt'),
    );
    await this.eventBus.subscribe<OrderEventPayload>('ORDER_READY', (payload) =>
      this.sendTemplate(payload, 'order_ready_pickup'),
    );
  }

  private async sendTemplate(payload: OrderEventPayload, templateName: string) {
    const tenant = await this.prisma.tenant.findUnique({
      where: { id: payload.tenantId },
      select: { waUsedCurrent: true, waQuotaMonthly: true },
    });

    if (!tenant || tenant.waUsedCurrent >= tenant.waQuotaMonthly) {
      await this.prisma.whatsAppLog.create({
        data: {
          tenantId: payload.tenantId,
          orderId: payload.orderId,
          templateName,
          status: 'QUOTA_EXCEEDED',
          costInr: 0,
        },
      });
      this.logger.warn(`WhatsApp quota exceeded for tenant ${payload.tenantId}`);
      return;
    }

    const trackingUrl = `${process.env.APP_PUBLIC_URL || 'http://localhost:5173'}/track/${payload.publicToken}`;
    const cleanPhone = payload.customerPhone.replace(/\D/g, '').slice(-10);

    if (!process.env.META_PHONE_NUMBER_ID || !process.env.META_ACCESS_TOKEN) {
      this.logger.log(
        `[WA MOCK] To: +91${cleanPhone} | Template: ${templateName} | Hi ${payload.customerName}, Order ${payload.orderNumber} at ${payload.storeName} (${payload.amountLabel}). Track: ${trackingUrl}`,
      );
      return;
    }

    const res = await fetch(
      `https://graph.facebook.com/v21.0/${process.env.META_PHONE_NUMBER_ID}/messages`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${process.env.META_ACCESS_TOKEN}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          messaging_product: 'whatsapp',
          to: `91${cleanPhone}`,
          type: 'template',
          template: {
            name: templateName,
            language: { code: 'en' },
            components: [
              {
                type: 'body',
                parameters: [
                  { type: 'text', text: payload.customerName },
                  { type: 'text', text: payload.orderNumber },
                  { type: 'text', text: payload.storeName },
                  { type: 'text', text: payload.amountLabel },
                  { type: 'text', text: trackingUrl },
                ],
              },
            ],
          },
        }),
      },
    );

    if (!res.ok) {
      const errorText = await res.text();
      this.logger.error(`Meta WhatsApp API failed (${res.status}): ${errorText}`);
    } else {
      this.logger.log(`WhatsApp sent (${templateName}) to +91${cleanPhone} for ${payload.orderNumber}`);
    }

    const status = res.ok ? 'SENT' : 'FAILED';
    await this.prisma.$transaction([
      this.prisma.whatsAppLog.create({
        data: {
          tenantId: payload.tenantId,
          orderId: payload.orderId,
          templateName,
          status,
          costInr: res.ok ? 0.115 : 0,
        },
      }),
      ...(res.ok
        ? [
            this.prisma.tenant.update({
              where: { id: payload.tenantId },
              data: { waUsedCurrent: { increment: 1 } },
            }),
          ]
        : []),
    ]);
  }
}
