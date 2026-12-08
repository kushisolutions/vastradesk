import {
  Controller,
  Get,
  Post,
  Query,
  Body,
  Param,
  Headers,
  Header,
  UnauthorizedException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { PrismaService } from '../../common/prisma/prisma.service';
import { WhatsAppWorker, OrderWaEvent } from './whatsapp.worker';

@Controller('api/v1')
export class WhatsappController {
  constructor(
    private readonly whatsappWorker: WhatsAppWorker,
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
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
  async resendOrderWhatsapp(
    @Headers('authorization') authHeader: string | undefined,
    @Param('id') orderId: string,
  ) {
    const token = authHeader?.replace(/^Bearer\s+/i, '').trim();
    if (!token) throw new UnauthorizedException('Missing bearer token');

    let payload: any;
    try {
      payload = this.jwtService.verify(token, {
        secret: process.env.JWT_SECRET || 'vastradesk_local_jwt_secret_change_in_prod',
      });
    } catch {
      throw new UnauthorizedException('Invalid or expired token');
    }

    const order = await this.prisma.order.findFirst({
      where: { id: orderId, tenantId: payload.tenantId },
    });
    if (!order) throw new NotFoundException('Order not found');

    const event: OrderWaEvent =
      order.status === 'DELIVERED'
        ? 'ORDER_DELIVERED'
        : order.status === 'READY'
          ? 'ORDER_READY'
          : 'ORDER_CREATED';

    await this.whatsappWorker.sendOrderNotification(payload.tenantId, order.id, event);
    return { queued: true, event, orderNumber: order.orderNumber };
  }
}