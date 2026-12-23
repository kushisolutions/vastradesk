import { Controller, Logger } from '@nestjs/common';
import { Ctx, EventPattern, Payload, RmqContext } from '@nestjs/microservices';
import { OrderWaEvent, WhatsAppWorker } from './whatsapp.worker';

export interface WhatsAppOrderJobPayload {
  tenantId: string;
  orderId: string;
  event: OrderWaEvent;
  allowDuplicate?: boolean;
}

@Controller()
export class WhatsAppConsumer {
  private readonly logger = new Logger(WhatsAppConsumer.name);

  constructor(private readonly whatsappWorker: WhatsAppWorker) {}

  @EventPattern('whatsapp.send_order_notification')
  async handleOrderNotification(
    @Payload() data: WhatsAppOrderJobPayload,
    @Ctx() context: RmqContext,
  ) {
    const channel = context.getChannelRef();
    const originalMsg = context.getMessage();

    if (!data?.tenantId || !data?.orderId || !data?.event) {
      this.logger.warn(`Dropping malformed WhatsApp job: ${JSON.stringify(data)}`);
      channel.ack(originalMsg);
      return;
    }

    try {
      const result = await this.whatsappWorker.sendOrderNotification(
        data.tenantId,
        data.orderId,
        data.event,
        { allowDuplicate: Boolean(data.allowDuplicate) },
      );

      this.logger.log(
        `Queue job done [${data.event}] order=${data.orderId} -> status=${result.status}`,
      );
      channel.ack(originalMsg);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      this.logger.error(
        `Queue job failed [${data.event}] order=${data.orderId}: ${message}`,
      );
      channel.nack(originalMsg, false, false);
    }
  }
}