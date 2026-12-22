import {
  BadRequestException,
  Injectable,
  InternalServerErrorException,
  Logger,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { createHmac, timingSafeEqual } from 'crypto';
import { PrismaService } from '../../common/prisma/prisma.service';
import { runtimeCache } from '../../common/cache/runtime-cache';

export type PaidPlanTier = 'STARTER' | 'GROWTH' | 'PRO';
export type BillingCycleType = 'MONTHLY' | 'ANNUAL';

export interface RazorpayNotes {
  tenantId?: string;
  planId?: string;
  planTier?: string;
  billingCycle?: string;
  [key: string]: string | undefined;
}

export interface RazorpayOrderEntity {
  id: string;
  amount: number;
  amount_paid?: number;
  currency: string;
  receipt?: string;
  status: string;
  notes?: RazorpayNotes;
}

export interface RazorpayPaymentEntity {
  id: string;
  order_id?: string | null;
  amount: number;
  currency: string;
  status: string;
  method?: string;
  error_code?: string | null;
  error_description?: string | null;
  error_reason?: string | null;
  notes?: RazorpayNotes;
}

export interface RazorpaySubscriptionEntity {
  id: string;
  plan_id?: string;
  status: string;
  current_start?: number | null;
  current_end?: number | null;
  ended_at?: number | null;
  notes?: RazorpayNotes;
}

export interface RazorpayWebhookPayload {
  entity?: string;
  account_id?: string;
  event: string;
  contains?: string[];
  created_at?: number;
  payload?: {
    payment?: { entity?: RazorpayPaymentEntity };
    order?: { entity?: RazorpayOrderEntity };
    subscription?: { entity?: RazorpaySubscriptionEntity };
  };
}

const PLAN_PRICING: Record<
  PaidPlanTier,
  { monthlyPrice: number; annualPrice: number; waQuotaMonthly: number; maxStaffCount: number }
> = {
  STARTER: { monthlyPrice: 999, annualPrice: 9990, waQuotaMonthly: 700, maxStaffCount: 1 },
  GROWTH: { monthlyPrice: 1499, annualPrice: 14990, waQuotaMonthly: 2000, maxStaffCount: 5 },
  PRO: { monthlyPrice: 2499, annualPrice: 24990, waQuotaMonthly: 3000, maxStaffCount: 999 },
};

@Injectable()
export class BillingService {
  private readonly logger = new Logger(BillingService.name);

  constructor(private readonly prisma: PrismaService) {}

  private normalizePaidTier(raw?: string): PaidPlanTier | null {
    const upper = String(raw || '').trim().toUpperCase();
    if (upper === 'STARTER' || upper === 'GROWTH' || upper === 'PRO') {
      return upper;
    }
    if (upper.includes('PRO')) return 'PRO';
    if (upper.includes('GROWTH')) return 'GROWTH';
    if (upper.includes('STARTER')) return 'STARTER';
    return null;
  }

  private normalizeTier(raw?: string): PaidPlanTier {
    const parsed = this.normalizePaidTier(raw);
    if (parsed) {
      return parsed;
    }
    throw new BadRequestException('Invalid plan tier. Choose STARTER, GROWTH, or PRO.');
  }

  private normalizeCycle(raw?: string): BillingCycleType {
    return String(raw || 'MONTHLY').trim().toUpperCase() === 'ANNUAL' ? 'ANNUAL' : 'MONTHLY';
  }

  private getKeyId(): string {
    const keyId = (process.env.RAZORPAY_KEY_ID || '').trim();
    if (!keyId) {
      throw new UnauthorizedException('RAZORPAY_KEY_ID is not configured on the server.');
    }
    return keyId;
  }

  private getKeySecret(): string {
    const secret = (process.env.RAZORPAY_KEY_SECRET || '').trim();
    if (!secret) {
      throw new UnauthorizedException('RAZORPAY_KEY_SECRET is not configured on the server.');
    }
    return secret;
  }

  private getWebhookSecret(): string {
    const secret = (process.env.RAZORPAY_WEBHOOK_SECRET || '').trim();
    if (!secret) {
      throw new InternalServerErrorException('RAZORPAY_WEBHOOK_SECRET is not configured.');
    }
    return secret;
  }

  verifyWebhookSignature(rawBody: Buffer, signature: string): boolean {
    const secret = this.getWebhookSecret();
    const expectedHex = createHmac('sha256', secret).update(rawBody).digest('hex');
    const a = Buffer.from(expectedHex, 'utf8');
    const b = Buffer.from(signature, 'utf8');
    if (a.length !== b.length) return false;
    return timingSafeEqual(a, b);
  }

  private computeNextPeriodEnd(
    currentExpiry: Date | string | null | undefined,
    billingCycle: BillingCycleType,
    explicitUnixSec?: number | null,
    now = new Date(),
  ): { periodStart: Date; periodEnd: Date } {
    if (explicitUnixSec && Number.isFinite(explicitUnixSec) && explicitUnixSec > 0) {
      const end = new Date(explicitUnixSec * 1000);
      const start =
        currentExpiry && new Date(currentExpiry).getTime() > now.getTime()
          ? new Date(currentExpiry)
          : now;
      return {
        periodStart: start,
        periodEnd: end > start ? end : new Date(start.getTime() + 30 * 86400000),
      };
    }

    const days = billingCycle === 'ANNUAL' ? 365 : 30;
    const baseMs =
      currentExpiry && new Date(currentExpiry).getTime() > now.getTime()
        ? new Date(currentExpiry).getTime()
        : now.getTime();
    const periodStart = new Date(baseMs);
    const periodEnd = new Date(baseMs + days * 24 * 60 * 60 * 1000);
    return { periodStart, periodEnd };
  }

  async createOrder(
    claims: any,
    input: { planTier?: string; billingCycle?: string; amountPaise?: number },
  ) {
    const tenantId = claims?.tenantId;
    if (!tenantId) {
      throw new UnauthorizedException('Store context missing from session.');
    }

    const keyId = this.getKeyId();
    const keySecret = this.getKeySecret();

    const tenant: any = await this.prisma.tenant.findUnique({ where: { id: tenantId } });
    if (!tenant) {
      throw new NotFoundException('Store not found.');
    }

    const planTier = this.normalizeTier(input.planTier);
    const billingCycle = this.normalizeCycle(input.billingCycle);
    const plan = PLAN_PRICING[planTier];
    const rupeesAmount = billingCycle === 'ANNUAL' ? plan.annualPrice : plan.monthlyPrice;
    const computedPaise = rupeesAmount * 100;
    const amount =
      input.amountPaise !== undefined ? Math.floor(Number(input.amountPaise)) : computedPaise;

    if (!Number.isFinite(amount) || amount < 100) {
      throw new BadRequestException('Minimum order amount is 100 paise (₹1.00).');
    }

    const currency = 'INR';
    const receipt = `sub_${tenant.storeCode || tenantId.slice(0, 8)}_${Date.now()}`.slice(0, 40);

    const basicAuth = Buffer.from(`${keyId}:${keySecret}`).toString('base64');
    let rzResponse: Response;
    try {
      rzResponse = await fetch('https://api.razorpay.com/v1/orders', {
        method: 'POST',
        headers: {
          Authorization: `Basic ${basicAuth}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          amount,
          currency,
          receipt,
          notes: {
            tenantId,
            storeCode: tenant.storeCode || '',
            planId: planTier,
            planTier,
            billingCycle,
          },
        }),
      });
    } catch {
      throw new InternalServerErrorException('Failed to reach Razorpay Orders API.');
    }

    const rzPayload: any = await rzResponse.json().catch(() => ({}));
    if (!rzResponse.ok) {
      if (rzResponse.status === 401) {
        throw new UnauthorizedException('Razorpay authentication failed. Check API keys.');
      }
      throw new InternalServerErrorException(
        rzPayload?.error?.description || 'Unable to create Razorpay order.',
      );
    }

    const now = new Date();
    const { periodEnd } = this.computeNextPeriodEnd(null, billingCycle, null, now);
    const baseAmount = amount / 100;

    await (this.prisma as any).subscriptionPayment
      ?.create?.({
        data: {
          tenantId,
          planTier,
          billingCycle,
          baseAmount,
          gstAmount: 0,
          totalAmount: baseAmount,
          paymentProvider: 'RAZORPAY',
          providerOrderId: rzPayload.id,
          status: 'PENDING',
          periodStart: now,
          periodEnd,
          createdByUserId: claims?.sub || claims?.userId || null,
          notes: `Razorpay order ${rzPayload.id} for ${planTier} (${billingCycle})`,
        },
      })
      .catch(() => null);

    return {
      order_id: rzPayload.id,
      amount: rzPayload.amount,
      currency: rzPayload.currency || currency,
      key_id: keyId,
      planTier,
      billingCycle,
      storeName: tenant.name,
      storePhone: tenant.phone,
    };
  }

  async verifyPayment(
    claims: any,
    input: {
      razorpay_order_id?: string;
      razorpay_payment_id?: string;
      razorpay_signature?: string;
      planTier?: string;
      billingCycle?: string;
    },
  ) {
    const tenantId = claims?.tenantId;
    if (!tenantId) {
      throw new UnauthorizedException('Store context missing from session.');
    }

    const orderId = String(input.razorpay_order_id || '').trim();
    const paymentId = String(input.razorpay_payment_id || '').trim();
    const signature = String(input.razorpay_signature || '').trim();

    if (!orderId || !paymentId || !signature) {
      throw new BadRequestException(
        'razorpay_order_id, razorpay_payment_id, and razorpay_signature are required.',
      );
    }

    const secret = this.getKeySecret();
    const expectedSignature = createHmac('sha256', secret)
      .update(`${orderId}|${paymentId}`)
      .digest('hex');

    const a = Buffer.from(expectedSignature, 'utf8');
    const b = Buffer.from(signature, 'utf8');
    if (a.length !== b.length || !timingSafeEqual(a, b)) {
      await (this.prisma as any).subscriptionPayment
        ?.updateMany?.({
          where: { providerOrderId: orderId, tenantId },
          data: { status: 'FAILED', providerPaymentId: paymentId },
        })
        .catch(() => null);
      throw new BadRequestException('Payment signature verification failed.');
    }

    const existing: any = await this.prisma.tenant.findUnique({ where: { id: tenantId } });
    if (!existing) {
      throw new NotFoundException('Store not found.');
    }

    const existingPayment = await (this.prisma as any).subscriptionPayment
      ?.findUnique?.({ where: { providerOrderId: orderId } })
      .catch(() => null);

    const planTier = this.normalizeTier(input.planTier || existingPayment?.planTier || 'GROWTH');
    const billingCycle = this.normalizeCycle(
      input.billingCycle || existingPayment?.billingCycle || 'MONTHLY',
    );
    const plan = PLAN_PRICING[planTier];

    const now = new Date();
    const { periodStart, periodEnd: nextPeriodEnd } = this.computeNextPeriodEnd(
      existing.currentPeriodEnd,
      billingCycle,
      null,
      now,
    );

    const updatedTenant = await this.prisma.tenant.update({
      where: { id: tenantId },
      data: {
        planTier,
        subscriptionStatus: 'ACTIVE',
        billingCycle,
        currentPeriodStart: periodStart,
        currentPeriodEnd: nextPeriodEnd,
        waQuotaMonthly: plan.waQuotaMonthly,
        maxStaffCount: plan.maxStaffCount,
        status: 'ACTIVE',
      } as any,
    });
    runtimeCache.invalidateTenant(tenantId);
    runtimeCache.invalidatePrefix('public:stores');

    if (existingPayment) {
      await (this.prisma as any).subscriptionPayment
        ?.update?.({
          where: { providerOrderId: orderId },
          data: {
            planTier,
            billingCycle,
            providerPaymentId: paymentId,
            status: 'PAID',
            periodStart,
            periodEnd: nextPeriodEnd,
          },
        })
        .catch(() => null);
    } else {
      const amount = billingCycle === 'ANNUAL' ? plan.annualPrice : plan.monthlyPrice;
      await (this.prisma as any).subscriptionPayment
        ?.create?.({
          data: {
            tenantId,
            planTier,
            billingCycle,
            baseAmount: amount,
            gstAmount: 0,
            totalAmount: amount,
            paymentProvider: 'RAZORPAY',
            providerOrderId: orderId,
            providerPaymentId: paymentId,
            status: 'PAID',
            periodStart,
            periodEnd: nextPeriodEnd,
            createdByUserId: claims?.sub || claims?.userId || null,
          },
        })
        .catch(() => null);
    }

    return {
      verified: true,
      order_id: orderId,
      payment_id: paymentId,
      tenant: updatedTenant,
    };
  }

  async processWebhook(params: {
    rawBody: Buffer;
    signature: string;
    eventIdHeader?: string;
    parsedBody: unknown;
  }) {
    const { rawBody, signature, eventIdHeader, parsedBody } = params;

    if (!this.verifyWebhookSignature(rawBody, signature)) {
      this.logger.warn('Rejected Razorpay webhook due to invalid HMAC-SHA256 signature.');
      throw new BadRequestException('Invalid Razorpay webhook signature.');
    }

    const body = (parsedBody || JSON.parse(rawBody.toString('utf8'))) as RazorpayWebhookPayload;
    const eventType = String(body?.event || '').trim();
    if (!eventType) {
      throw new BadRequestException('Webhook payload missing event type.');
    }

    const orderEntity = body?.payload?.order?.entity;
    const paymentEntity = body?.payload?.payment?.entity;
    const subEntity = body?.payload?.subscription?.entity;

    const entityId =
      orderEntity?.id || paymentEntity?.id || subEntity?.id || 'unknown_entity';
    const idempotencyKey =
      eventIdHeader || `${eventType}:${entityId}:${body?.created_at ?? '0'}`;

    const notes: RazorpayNotes = {
      ...(orderEntity?.notes || {}),
      ...(paymentEntity?.notes || {}),
      ...(subEntity?.notes || {}),
    };

    return this.prisma.$transaction(async (tx) => {
      const webhookModel = (tx as any).webhookEvent;
      if (webhookModel) {
        const alreadyProcessed = await webhookModel.findUnique({
          where: { eventId: idempotencyKey },
        });
        if (alreadyProcessed) {
          this.logger.log(
            `Duplicate Razorpay webhook ignored (idempotencyKey=${idempotencyKey}, event=${eventType})`,
          );
          return { received: true, duplicate: true, event: eventType };
        }
      }

      let tenantId = (notes.tenantId || '').trim() || null;
      const relatedOrderId = paymentEntity?.order_id || orderEntity?.id || null;

      if (!tenantId && relatedOrderId) {
        const existingPay = await (tx as any).subscriptionPayment?.findUnique?.({
          where: { providerOrderId: relatedOrderId },
          select: { tenantId: true },
        });
        if (existingPay?.tenantId) {
          tenantId = existingPay.tenantId;
        }
      }

      const tenant: any = tenantId
        ? await tx.tenant.findUnique({ where: { id: tenantId } })
        : null;

      switch (eventType) {
        case 'order.paid': {
          if (!orderEntity || !tenant) {
            this.logger.warn(
              `order.paid received without resolvable tenant/order (orderId=${orderEntity?.id}, tenantId=${tenantId})`,
            );
            break;
          }

          const existingPayment = await (tx as any).subscriptionPayment?.findUnique?.({
            where: { providerOrderId: orderEntity.id },
          });

          if (existingPayment?.status === 'PAID') {
            this.logger.log(`order.paid already marked PAID for orderId=${orderEntity.id}`);
            break;
          }

          const planTier =
            this.normalizePaidTier(notes.planTier || notes.planId || existingPayment?.planTier) ||
            'GROWTH';
          const billingCycle = this.normalizeCycle(
            notes.billingCycle || existingPayment?.billingCycle || 'MONTHLY',
          );
          const plan = PLAN_PRICING[planTier];
          const now = new Date();
          const { periodStart, periodEnd } = this.computeNextPeriodEnd(
            tenant.currentPeriodEnd,
            billingCycle,
            null,
            now,
          );
          const amountRupees =
            typeof orderEntity.amount === 'number' && orderEntity.amount > 0
              ? orderEntity.amount / 100
              : billingCycle === 'ANNUAL'
                ? plan.annualPrice
                : plan.monthlyPrice;

          await tx.tenant.update({
            where: { id: tenant.id },
            data: {
              planTier,
              subscriptionStatus: 'ACTIVE',
              billingCycle,
              currentPeriodStart: periodStart,
              currentPeriodEnd: periodEnd,
              waQuotaMonthly: plan.waQuotaMonthly,
              maxStaffCount: plan.maxStaffCount,
              status: 'ACTIVE',
            } as any,
          });

          if (existingPayment) {
            await (tx as any).subscriptionPayment?.update?.({
              where: { providerOrderId: orderEntity.id },
              data: {
                planTier,
                billingCycle,
                baseAmount: amountRupees,
                totalAmount: amountRupees,
                status: 'PAID',
                periodStart,
                periodEnd,
                notes: `${existingPayment.notes || ''} | Settled via order.paid`.trim(),
              },
            });
          } else {
            await (tx as any).subscriptionPayment?.create?.({
              data: {
                tenantId: tenant.id,
                planTier,
                billingCycle,
                baseAmount: amountRupees,
                gstAmount: 0,
                totalAmount: amountRupees,
                paymentProvider: 'RAZORPAY',
                providerOrderId: orderEntity.id,
                status: 'PAID',
                periodStart,
                periodEnd,
                notes: `Settled via webhook order.paid (${orderEntity.id})`,
              },
            });
          }

          this.logger.log(
            `order.paid applied for tenant=${tenant.id}, order=${orderEntity.id}, plan=${planTier}, periodEnd=${periodEnd.toISOString()}`,
          );
          break;
        }

        case 'payment.failed': {
          const errCode = paymentEntity?.error_code || 'PAYMENT_FAILED';
          const errDesc =
            paymentEntity?.error_description ||
            paymentEntity?.error_reason ||
            'Payment failed at provider.';
          const failureNote = `[payment.failed ${paymentEntity?.id || ''}] ${errCode}: ${errDesc}`;

          if (paymentEntity?.order_id) {
            const existingPay = await (tx as any).subscriptionPayment?.findUnique?.({
              where: { providerOrderId: paymentEntity.order_id },
            });
            if (existingPay && existingPay.status !== 'PAID') {
              await (tx as any).subscriptionPayment?.update?.({
                where: { providerOrderId: paymentEntity.order_id },
                data: {
                  providerPaymentId: paymentEntity.id,
                  status: 'FAILED',
                  notes: `${existingPay.notes ? `${existingPay.notes} | ` : ''}${failureNote}`,
                },
              });
            }
          } else if (tenant) {
            await (tx as any).subscriptionPayment?.create?.({
              data: {
                tenantId: tenant.id,
                planTier: this.normalizePaidTier(notes.planTier || notes.planId) || 'GROWTH',
                billingCycle: this.normalizeCycle(notes.billingCycle),
                baseAmount:
                  typeof paymentEntity?.amount === 'number' ? paymentEntity.amount / 100 : 0,
                gstAmount: 0,
                totalAmount:
                  typeof paymentEntity?.amount === 'number' ? paymentEntity.amount / 100 : 0,
                paymentProvider: 'RAZORPAY',
                providerPaymentId: paymentEntity?.id || null,
                status: 'FAILED',
                periodStart: new Date(),
                periodEnd: new Date(),
                notes: failureNote,
              },
            });
          }

          this.logger.warn(
            `payment.failed recorded for tenant=${tenant?.id || 'unknown'}, payment=${paymentEntity?.id}: ${errCode} - ${errDesc}`,
          );
          break;
        }

        case 'subscription.activated':
        case 'subscription.charged': {
          if (!subEntity || !tenant) {
            this.logger.warn(
              `${eventType} received without resolvable tenant/subscription (subId=${subEntity?.id}, tenantId=${tenantId})`,
            );
            break;
          }

          const planTier =
            this.normalizePaidTier(notes.planTier || notes.planId || subEntity.plan_id) ||
            this.normalizePaidTier(tenant.planTier) ||
            'GROWTH';
          const billingCycle = this.normalizeCycle(
            notes.billingCycle || tenant.billingCycle || 'MONTHLY',
          );
          const plan = PLAN_PRICING[planTier];
          const now = new Date();
          const { periodStart, periodEnd } = this.computeNextPeriodEnd(
            tenant.currentPeriodEnd,
            billingCycle,
            subEntity.current_end,
            now,
          );

          await tx.tenant.update({
            where: { id: tenant.id },
            data: {
              planTier,
              subscriptionStatus: 'ACTIVE',
              billingCycle,
              currentPeriodStart: periodStart,
              currentPeriodEnd: periodEnd,
              waQuotaMonthly: plan.waQuotaMonthly,
              maxStaffCount: plan.maxStaffCount,
              status: 'ACTIVE',
            } as any,
          });

          if (paymentEntity?.id) {
            const amountRupees =
              typeof paymentEntity.amount === 'number' && paymentEntity.amount > 0
                ? paymentEntity.amount / 100
                : billingCycle === 'ANNUAL'
                  ? plan.annualPrice
                  : plan.monthlyPrice;
            await (tx as any).subscriptionPayment
              ?.upsert?.({
                where: { providerPaymentId: paymentEntity.id },
                update: {
                  status: 'PAID',
                  periodStart,
                  periodEnd,
                },
                create: {
                  tenantId: tenant.id,
                  planTier,
                  billingCycle,
                  baseAmount: amountRupees,
                  gstAmount: 0,
                  totalAmount: amountRupees,
                  paymentProvider: 'RAZORPAY',
                  providerOrderId: paymentEntity.order_id || null,
                  providerPaymentId: paymentEntity.id,
                  status: 'PAID',
                  periodStart,
                  periodEnd,
                  notes: `${eventType} for subscription ${subEntity.id}`,
                },
              })
              .catch(() => null);
          }

          this.logger.log(
            `${eventType} applied for tenant=${tenant.id}, subscription=${subEntity.id}, periodEnd=${periodEnd.toISOString()}`,
          );
          break;
        }

        case 'subscription.pending': {
          if (!tenant) break;
          await tx.tenant.update({
            where: { id: tenant.id },
            data: {
              subscriptionStatus: 'PAST_DUE',
            } as any,
          });
          this.logger.warn(
            `subscription.pending -> PAST_DUE for tenant=${tenant.id}, subscription=${subEntity?.id || 'n/a'}`,
          );
          break;
        }

        case 'subscription.halted':
        case 'subscription.cancelled': {
          if (!tenant) break;
          const targetStatus =
            eventType === 'subscription.halted' ? 'HALTED' : 'CANCELLED';
          const periodEndMs = tenant.currentPeriodEnd
            ? new Date(tenant.currentPeriodEnd).getTime()
            : 0;
          const periodStillActive = periodEndMs > Date.now();

          await tx.tenant.update({
            where: { id: tenant.id },
            data: {
              subscriptionStatus: targetStatus,
              ...(!periodStillActive
                ? {
                    planTier: 'TRIAL',
                    waQuotaMonthly: 150,
                    maxStaffCount: 1,
                    status: 'SUSPENDED',
                  }
                : {}),
            } as any,
          });

          this.logger.warn(
            `${eventType} -> ${targetStatus} for tenant=${tenant.id} (periodStillActive=${periodStillActive})`,
          );
          break;
        }

        default: {
          this.logger.log(`Unhandled Razorpay webhook event acknowledged: ${eventType}`);
          break;
        }
      }

      if (webhookModel) {
        await webhookModel.create({
          data: {
            eventId: idempotencyKey,
            eventType,
            provider: 'RAZORPAY',
            tenantId: tenant?.id || tenantId || null,
            entityId,
            payload: body as any,
          },
        });
      }

      return { received: true, duplicate: false, event: eventType };
    });
  }
}