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
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../../common/prisma/prisma.service';
import { verifyRequestSession } from '../../common/auth/session.util';
import { WhatsAppWorker, OrderWaEvent } from './whatsapp.worker';

@Controller('api/v1')
export class WhatsappController {
  constructor(
    private readonly whatsappWorker: WhatsAppWorker,
    private readonly prisma: PrismaService,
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

  @Post('orders/:id/resend-whatsapp')
  @Post('orders/:id/notify-whatsapp')
  async resendOrderWhatsapp(
    @Req() req: any,
    @Headers('authorization') authHeader: string | undefined,
    @Param('id') orderId: string,
  ) {
    const claims = verifyRequestSession(req, authHeader);

    const order = await this.prisma.order.findFirst({
      where: { id: orderId, tenantId: claims.tenantId },
    });
    if (!order) throw new NotFoundException('Order not found');

    const normalizedStatus = String(order.status || '').toUpperCase();
    const event: OrderWaEvent =
      normalizedStatus === 'DELIVERED'
        ? 'ORDER_DELIVERED'
        : normalizedStatus === 'READY' || normalizedStatus === 'READY_FOR_PICKUP'
          ? 'ORDER_READY'
          : 'ORDER_CREATED';

    const result = await this.whatsappWorker.sendOrderNotification(
      claims.tenantId,
      order.id,
      event,
    );
    return {
      queued: result.sent,
      status: result.status,
      errorMessage: result.errorMessage || null,
      event,
      orderNumber: order.orderNumber,
    };
  }
}