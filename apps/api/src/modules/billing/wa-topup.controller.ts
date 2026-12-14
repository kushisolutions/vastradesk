import {
  BadRequestException,
  Body,
  Controller,
  Headers,
  Post,
  Req,
} from '@nestjs/common';
import { createHmac, timingSafeEqual } from 'crypto';
import Razorpay = require('razorpay');
import { PrismaService } from '../../common/prisma/prisma.service';
import { verifyRequestSession } from '../../common/auth/session.util';
import { runtimeCache } from '../../common/cache/runtime-cache';
import { WA_ADDON_PACK_MAP, WaAddonPackCode } from '../../common/billing/wa-plans.config';

const RazorpayCtor =
  (Razorpay as unknown as { default?: typeof Razorpay }).default || Razorpay;

@Controller(['billing/topup', 'api/v1/billing/topup'])
export class WaTopupController {
  private readonly razorpay: InstanceType<typeof RazorpayCtor>;

  constructor(private readonly prisma: PrismaService) {
    const keyId = process.env.RAZORPAY_KEY_ID || '';
    const keySecret = process.env.RAZORPAY_KEY_SECRET || '';
    this.razorpay = new RazorpayCtor({
      key_id: keyId,
      key_secret: keySecret,
    });
  }

  @Post('create-order')
  async createTopupOrder(
    @Req() req: any,
    @Headers('authorization') authHeader: string | undefined,
    @Body() body: { packCode?: WaAddonPackCode },
  ) {
    const claims = verifyRequestSession(req, authHeader);
    const code = String(body?.packCode || '').trim().toUpperCase();
    const pack = WA_ADDON_PACK_MAP[code];

    if (!pack) {
      throw new BadRequestException(
        'Invalid WhatsApp pack. Choose PACK_100, PACK_200, or PACK_300.',
      );
    }

    const tenant = await this.prisma.tenant.findUnique({
      where: { id: claims.tenantId },
      select: { id: true, storeCode: true, name: true },
    });
    if (!tenant) {
      throw new BadRequestException('Store not found.');
    }

    const receipt = `wa_${tenant.storeCode || tenant.id.slice(-6)}_${Date.now()}`.slice(0, 40);
    const rzpOrder = await this.razorpay.orders.create({
      amount: pack.amountPaise,
      currency: 'INR',
      receipt,
      notes: {
        tenantId: tenant.id,
        packCode: pack.code,
        messages: String(pack.messages),
      },
    });

    await this.prisma.waTopupOrder.create({
      data: {
        tenantId: tenant.id,
        packCode: pack.code,
        messagesAdded: pack.messages,
        amountRupees: pack.priceRupees,
        razorpayOrderId: rzpOrder.id,
        status: 'CREATED',
      },
    });

    return {
      key_id: process.env.RAZORPAY_KEY_ID,
      order_id: rzpOrder.id,
      amount: rzpOrder.amount,
      currency: rzpOrder.currency || 'INR',
      packCode: pack.code,
      messages: pack.messages,
    };
  }

  @Post('verify-payment')
  async verifyTopupPayment(
    @Req() req: any,
    @Headers('authorization') authHeader: string | undefined,
    @Body()
    body: {
      razorpay_order_id?: string;
      razorpay_payment_id?: string;
      razorpay_signature?: string;
      packCode?: WaAddonPackCode;
    },
  ) {
    const claims = verifyRequestSession(req, authHeader);
    const orderId = String(body?.razorpay_order_id || '').trim();
    const paymentId = String(body?.razorpay_payment_id || '').trim();
    const signature = String(body?.razorpay_signature || '').trim();

    if (!orderId || !paymentId || !signature) {
      throw new BadRequestException('Missing Razorpay payment verification details.');
    }

    const secret = process.env.RAZORPAY_KEY_SECRET || '';
    const expectedSig = createHmac('sha256', secret)
      .update(`${orderId}|${paymentId}`)
      .digest('hex');

    const sigBuf = Buffer.from(signature, 'utf8');
    const expBuf = Buffer.from(expectedSig, 'utf8');
    const valid =
      sigBuf.length === expBuf.length && timingSafeEqual(sigBuf, expBuf);

    if (!valid) {
      throw new BadRequestException('Invalid Razorpay payment signature.');
    }

    const result = await this.prisma.$transaction(async (tx) => {
      const topupRecord = await tx.waTopupOrder.findUnique({
        where: { razorpayOrderId: orderId },
      });

      if (!topupRecord || topupRecord.tenantId !== claims.tenantId) {
        throw new BadRequestException('Top-up order not found for this store.');
      }

      if (topupRecord.status === 'PAID') {
        const currentTenant = await tx.tenant.findUnique({
          where: { id: claims.tenantId },
        });
        return { tenant: currentTenant, alreadyCredited: true };
      }

      await tx.waTopupOrder.update({
        where: { id: topupRecord.id },
        data: {
          status: 'PAID',
          razorpayPaymentId: paymentId,
        },
      });

      const updatedTenant = await tx.tenant.update({
        where: { id: claims.tenantId },
        data: {
          waAddonRemaining: {
            increment: Number(topupRecord.messagesAdded || 0),
          },
        },
      });

      return { tenant: updatedTenant, alreadyCredited: false };
    });

    if (typeof (runtimeCache as any).invalidateTenant === 'function') {
      (runtimeCache as any).invalidateTenant(claims.tenantId);
    }

    return {
      success: true,
      alreadyCredited: result.alreadyCredited,
      tenant: result.tenant,
    };
  }
}