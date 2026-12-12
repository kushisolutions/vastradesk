import {
  BadRequestException,
  Body,
  Controller,
  Headers,
  HttpCode,
  Post,
  Req,
} from '@nestjs/common';
import { verifyRequestSession } from '../../common/auth/session.util';
import { BillingService } from './billing.service';

@Controller(['billing', 'api/v1/billing', 'api'])
export class BillingController {
  constructor(private readonly billingService: BillingService) {}

  @Post('create-order')
  async createOrder(
    @Req() req: any,
    @Headers('authorization') authHeader: string | undefined,
    @Body()
    body: {
      planTier?: string;
      billingCycle?: 'MONTHLY' | 'ANNUAL';
      amountPaise?: number;
      amount?: number;
    },
  ) {
    const claims = verifyRequestSession(req, authHeader);
    return this.billingService.createOrder(claims, {
      planTier: body.planTier,
      billingCycle: body.billingCycle,
      amountPaise: body.amountPaise ?? body.amount,
    });
  }

  @Post('verify-payment')
  async verifyPayment(
    @Req() req: any,
    @Headers('authorization') authHeader: string | undefined,
    @Body()
    body: {
      razorpay_order_id?: string;
      razorpay_payment_id?: string;
      razorpay_signature?: string;
      planTier?: string;
      billingCycle?: 'MONTHLY' | 'ANNUAL';
    },
  ) {
    const claims = verifyRequestSession(req, authHeader);
    return this.billingService.verifyPayment(claims, body);
  }

  @Post('webhook')
  @HttpCode(200)
  async handleWebhook(
    @Req() req: any,
    @Headers('x-razorpay-signature') signature: string | undefined,
    @Headers('x-razorpay-event-id') eventId: string | undefined,
    @Body() rawParsedBody: unknown,
  ) {
    const rawBody: Buffer | undefined = Buffer.isBuffer(req?.rawBody)
      ? req.rawBody
      : typeof req?.rawBody === 'string'
        ? Buffer.from(req.rawBody, 'utf8')
        : undefined;

    if (!rawBody || rawBody.length === 0) {
      throw new BadRequestException(
        'Missing raw request body for webhook signature verification.',
      );
    }

    if (!signature || !signature.trim()) {
      throw new BadRequestException('Missing x-razorpay-signature header.');
    }

    return this.billingService.processWebhook({
      rawBody,
      signature: signature.trim(),
      eventIdHeader: eventId?.trim() || undefined,
      parsedBody: rawParsedBody,
    });
  }
}