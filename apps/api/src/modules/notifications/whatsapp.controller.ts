import {
  Controller,
  Get,
  Post,
  Query,
  Body,
  Param,
  Req,
  Headers,
  Header,
  Inject,
  Optional,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { ClientProxy } from '@nestjs/microservices';
import { firstValueFrom, timeout } from 'rxjs';
import { PrismaService } from '../../common/prisma/prisma.service';
import { verifyRequestSession } from '../../common/auth/session.util';
import { WhatsAppWorker, OrderWaEvent } from './whatsapp.worker';
import { WhatsAppOrderJobPayload } from './whatsapp.consumer';

@Controller('api/v1')
export class WhatsappController {
  constructor(
    private readonly whatsappWorker: WhatsAppWorker,
    private readonly prisma: PrismaService,
    @Optional()
    @Inject('WHATSAPP_QUEUE')
    private readonly waQueue?: ClientProxy,
  ) {}

  @Get('webhooks/whatsapp')
  @Header('Content-Type', 'text/plain')
  verifyWebhook(
    @Query('hub.mode') mode: string,
    @Query('hub.verify_token') token: string,
    @Query('hub.challenge') challenge: string,
  ): string {
    const expected =
      process.env.META_WEBHOOK_VERIFY_TOKEN?.trim() || 'vastradesk_meta_verify_2026';

    if (mode === 'subscribe' && token === expected) {
      return challenge;
    }
    throw new ForbiddenException('Invalid Meta webhook verify token');
  }

  @Post('webhooks/whatsapp')
  async receiveWebhook(@Body() body: any) {
    await this.whatsappWorker.handleWebhookStatusUpdate(body);
    return { received: true };
  }

  @Get('orders/:id/whatsapp-preview')
  async previewOrderWhatsapp(
    @Req() req: any,
    @Headers('authorization') authHeader: string | undefined,
    @Param('id') orderId: string,
  ) {
    const claims = verifyRequestSession(req, authHeader);
    const [tenant, order] = await Promise.all([
      this.prisma.tenant.findUnique({ where: { id: claims.tenantId } }),
      this.prisma.order.findFirst({
        where: { id: orderId, tenantId: claims.tenantId },
        include: {
          items: { include: { service: true } },
          customer: true,
        },
      }),
    ]);

    if (!tenant || !order) throw new NotFoundException('Order not found');

    return {
      orderNumber: order.orderNumber,
      status: order.status,
      messages: {
        ORDER_CREATED: this.whatsappWorker.renderMessageForEvent(tenant, order, 'ORDER_CREATED'),
        ORDER_READY: this.whatsappWorker.renderMessageForEvent(tenant, order, 'ORDER_READY'),
        ORDER_DELIVERED: this.whatsappWorker.renderMessageForEvent(tenant, order, 'ORDER_DELIVERED'),
      },
      ownerMessages: {
        PAYMENT_SUCCESSFUL: this.whatsappWorker.renderMessageForEvent(
          tenant,
          order,
          'PAYMENT_SUCCESSFUL',
        ),
      },
    };
  }

  @Post('orders/:id/resend-whatsapp')
  @Post('orders/:id/notify-whatsapp')
  async resendOrderWhatsapp(
    @Req() req: any,
    @Headers('authorization') authHeader: string | undefined,
    @Param('id') orderId: string,
  ) {
    const claims = verifyRequestSession(req, authHeader);

    const [tenant, order] = await Promise.all([
      this.prisma.tenant.findUnique({ where: { id: claims.tenantId } }),
      this.prisma.order.findFirst({
        where: { id: orderId, tenantId: claims.tenantId },
        include: {
          items: { include: { service: true } },
          customer: true,
        },
      }),
    ]);
    if (!order) throw new NotFoundException('Order not found');

    const normalizedStatus = String(order.status || '').toUpperCase();
    const event: OrderWaEvent =
      normalizedStatus === 'DELIVERED'
        ? 'ORDER_DELIVERED'
        : normalizedStatus === 'READY' || normalizedStatus === 'READY_FOR_PICKUP'
          ? 'ORDER_READY'
          : 'ORDER_CREATED';

    const formattedMessage = tenant
      ? this.whatsappWorker.renderMessageForEvent(tenant, order, event)
      : null;

    if (this.waQueue) {
      const payload: WhatsAppOrderJobPayload = {
        tenantId: claims.tenantId,
        orderId: order.id,
        event,
        allowDuplicate: true,
      };
      try {
        await firstValueFrom(
          this.waQueue.emit('whatsapp.send_order_notification', payload).pipe(timeout(3000)),
        );
        return {
          queued: true,
          status: 'QUEUED',
          quotaExceeded: false,
          quota: null,
          errorMessage: null,
          event,
          orderNumber: order.orderNumber,
          formattedMessage,
        };
      } catch {
        // Fall through to direct execution if broker is unreachable
      }
    }

    const result = await this.whatsappWorker.sendOrderNotification(
      claims.tenantId,
      order.id,
      event,
      { allowDuplicate: true },
    );
    return {
      queued: result.sent,
      status: result.status,
      quotaExceeded: Boolean(result.quotaExceeded),
      quota: result.quota || null,
      errorMessage: result.errorMessage || null,
      event,
      orderNumber: order.orderNumber,
      formattedMessage: result.formattedMessage || formattedMessage,
    };
  }
}