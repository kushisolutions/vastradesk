import {
  BadRequestException,
  Body,
  Controller,
  Get,
  NotFoundException,
  Param,
  Patch,
} from '@nestjs/common';
import {
  DeliveryTaskStatus,
  DeliveryTaskType,
  OrderStatus,
  PaymentStatus,
  Prisma,
} from '@prisma/client';
import { randomBytes } from 'crypto';
import { PrismaService } from '../../common/prisma/prisma.service';
import { verifyRiderStopToken } from '../../common/auth/rider-stop-token.util';
import { runtimeCache } from '../../common/cache/runtime-cache';
import { hasActiveProSubscription } from '../../common/billing/entitlements.util';
import { OrderWaEvent, WhatsAppWorker } from '../notifications/whatsapp.worker';

interface StopLineItemInput {
  serviceId: string;
  quantity?: number;
  weightKg?: number | null;
  unitPrice?: number;
  pricingUnit?: string;
  itemNotes?: string;
}

function roundMoney(value: number): number {
  return Number(value.toFixed(2));
}

function roundWeightKg(value: number): number {
  return Number(value.toFixed(2));
}

function normalizePricingUnit(raw?: string): 'PIECE' | 'KG' {
  return String(raw || '').trim().toUpperCase() === 'KG' ? 'KG' : 'PIECE';
}

const STOP_TASK_INCLUDE = {
  tenant: {
    select: {
      id: true,
      name: true,
      storeCode: true,
      phone: true,
      address: true,
      upiVpa: true,
      gstEnabled: true,
      gstRate: true,
      gstInclusive: true,
      planTier: true,
      subscriptionStatus: true,
      currentPeriodEnd: true,
      status: true,
    },
  },
  order: {
    select: {
      id: true,
      orderNumber: true,
      publicToken: true,
      feedbackToken: true,
      status: true,
      totalAmount: true,
      paidAmount: true,
      paymentStatus: true,
      paymentMode: true,
      notes: true,
      expectedDeliveryAt: true,
      customer: {
        select: { name: true, phone: true, address: true },
      },
      items: {
        select: {
          id: true,
          serviceId: true,
          pricingUnit: true,
          quantity: true,
          weightKg: true,
          unitPrice: true,
          tagCode: true,
          itemNotes: true,
          service: {
            select: {
              id: true,
              itemName: true,
              serviceType: true,
              category: true,
              pricingUnit: true,
            },
          },
        },
      },
    },
  },
} as const;

/**
 * Option B: Zero-login signed single-stop controller for ad-hoc / part-time delivery partners.
 * Every request is cryptographically scoped strictly to the single (taskId, tenantId, orderId) in the token.
 */
@Controller('api/v1/public/rider-stop')
export class PublicRiderStopController {
  constructor(private readonly prisma: PrismaService) {}

  private fireWhatsApp(
    tenantId: string,
    orderId: string,
    event: OrderWaEvent,
    allowDuplicate = false,
  ): void {
    const worker = WhatsAppWorker.getInstance();
    if (!worker) return;
    void worker
      .sendOrderNotification(tenantId, orderId, event, { allowDuplicate })
      .catch(() => {});
  }

  private async loadCatalogForTenant(tenantId: string) {
    return runtimeCache.getOrLoad(`dispatch:${tenantId}:catalog`, 60_000, async () => {
      const [rates, legacy] = await Promise.all([
        (this.prisma as any).storeServiceRate
          ?.findMany?.({
            where: { tenantId, isVisibleInPos: true },
            include: { category: true, garmentType: true, service: true },
            orderBy: [{ basePrice: 'asc' }],
          })
          .catch(() => []) ?? [],
        this.prisma.service.findMany({
          where: { tenantId, isActive: true },
          orderBy: [{ category: 'asc' }, { itemName: 'asc' }],
        }),
      ]);

      const items: Array<{
        id: string;
        itemName: string;
        serviceType: string;
        category: string;
        pricingUnit: 'PIECE' | 'KG';
        minWeightKg: number | null;
        basePrice: number;
      }> = [];
      const seen = new Set<string>();

      for (const r of rates as any[]) {
        const price = Number(r.basePrice ?? 0);
        if (price <= 0) continue;
        const itemName = String(r.garmentType?.name || 'Garment').trim();
        const serviceType = String(r.service?.name || 'Dry Clean').trim();
        const key = `${itemName.toLowerCase()}::${serviceType.toLowerCase()}`;
        if (seen.has(key)) continue;
        seen.add(key);
        items.push({
          id: r.id,
          itemName,
          serviceType,
          category: String(r.category?.name || 'General'),
          pricingUnit: normalizePricingUnit(r.pricingUnit),
          minWeightKg: r.minWeightKg ? Number(r.minWeightKg) : null,
          basePrice: price,
        });
      }

      for (const s of legacy) {
        const price = Number(s.basePrice ?? 0);
        const itemName = s.itemName.replace(/^\[ARCHIVED\]\s*/, '').trim();
        const serviceType = (s.serviceType || 'Dry Clean').trim();
        const key = `${itemName.toLowerCase()}::${serviceType.toLowerCase()}`;
        if (seen.has(key)) continue;
        if (items.length > 0 && price <= 0) continue;
        seen.add(key);
        items.push({
          id: s.id,
          itemName,
          serviceType,
          category: s.category || 'General',
          pricingUnit: normalizePricingUnit((s as any).pricingUnit),
          minWeightKg: (s as any).minWeightKg ? Number((s as any).minWeightKg) : null,
          basePrice: price,
        });
      }

      return items;
    });
  }

  @Get(':token')
  async getStop(@Param('token') token: string) {
    const claims = verifyRiderStopToken(token);
    const task = await this.prisma.deliveryTask.findFirst({
      where: {
        id: claims.taskId,
        tenantId: claims.tenantId,
        orderId: claims.orderId,
      },
      include: STOP_TASK_INCLUDE,
    });

    if (!task) {
      throw new NotFoundException('Delivery stop not found.');
    }

    const needCatalog =
      task.type === DeliveryTaskType.PICKUP &&
      task.status !== DeliveryTaskStatus.COMPLETED &&
      task.status !== DeliveryTaskStatus.FAILED;

    const catalog = needCatalog
      ? await this.loadCatalogForTenant(claims.tenantId)
      : [];

    return {
      task: {
        id: task.id,
        type: task.type,
        status: task.status,
        addressLine: task.addressLine,
        pincode: task.pincode,
        slotDate: task.slotDate,
        slotWindow: task.slotWindow,
        collectedMode: task.collectedMode,
        collectedAt: task.collectedAt,
        notes: task.notes,
      },
      store: {
        name: task.tenant.name,
        storeCode: task.tenant.storeCode,
        phone: task.tenant.phone,
        address: task.tenant.address,
        upiVpa: task.tenant.upiVpa,
      },
      order: {
        id: task.order.id,
        orderNumber: task.order.orderNumber,
        status: task.order.status,
        totalAmount: Number(task.order.totalAmount || 0),
        paidAmount: Number(task.order.paidAmount || 0),
        paymentStatus: task.order.paymentStatus,
        notes: task.order.notes,
        customer: task.order.customer,
        items: task.order.items.map((it) => ({
          ...it,
          unitPrice: Number(it.unitPrice || 0),
          weightKg: it.weightKg ? Number(it.weightKg) : null,
        })),
      },
      catalog,
      expiresAt: new Date(claims.exp * 1000).toISOString(),
    };
  }

  @Patch(':token/en-route')
  async markStopEnRoute(@Param('token') token: string) {
    const claims = verifyRiderStopToken(token);
    const task = await this.prisma.deliveryTask.findFirst({
      where: {
        id: claims.taskId,
        tenantId: claims.tenantId,
        orderId: claims.orderId,
      },
    });
    if (!task) {
      throw new NotFoundException('Delivery stop not found.');
    }
    if (
      task.status === DeliveryTaskStatus.COMPLETED ||
      task.status === DeliveryTaskStatus.FAILED
    ) {
      throw new BadRequestException(`Stop is already ${task.status}.`);
    }

    const updated = await this.prisma.deliveryTask.update({
      where: { id: task.id },
      data: { status: DeliveryTaskStatus.EN_ROUTE },
    });

    runtimeCache.invalidatePrefix(`dispatch:${claims.tenantId}:`);
    runtimeCache.invalidateOrders(claims.tenantId);

    this.fireWhatsApp(
      claims.tenantId,
      claims.orderId,
      'PICKUP_RIDER_IN_PROGRESS',
      true,
    );

    return { ok: true, status: updated.status };
  }

  @Patch(':token/deliver')
  async completeStop(
    @Param('token') token: string,
    @Body()
    body: {
      mode?: 'UPI' | 'CASH';
      items?: StopLineItemInput[];
      notes?: string;
    },
  ) {
    const claims = verifyRiderStopToken(token);

    const { isDrop, billedInline } = await this.prisma.$transaction(async (tx) => {
      const task = await tx.deliveryTask.findFirst({
        where: {
          id: claims.taskId,
          tenantId: claims.tenantId,
          orderId: claims.orderId,
        },
        include: STOP_TASK_INCLUDE,
      });

      if (!task) {
        throw new NotFoundException('Delivery stop not found.');
      }
      if (
        task.status === DeliveryTaskStatus.COMPLETED ||
        task.status === DeliveryTaskStatus.FAILED
      ) {
        throw new BadRequestException('This stop has already been completed.');
      }
      if (task.status !== DeliveryTaskStatus.EN_ROUTE) {
        throw new BadRequestException(
          'Start the trip first before marking this stop completed.',
        );
      }

      const drop = task.type === DeliveryTaskType.DROP;
      if (drop && !body?.mode) {
        throw new BadRequestException(
          'Payment mode (UPI or CASH) is required to complete delivery.',
        );
      }

      await tx.deliveryTask.update({
        where: { id: task.id },
        data: {
          status: DeliveryTaskStatus.COMPLETED,
          collectedMode: drop ? body.mode : null,
          collectedAt: drop ? new Date() : null,
        },
      });

      let hasInlineItems = false;

      if (drop) {
        const feedbackToken =
          task.order.feedbackToken ||
          (hasActiveProSubscription(task.tenant)
            ? randomBytes(12).toString('hex')
            : null);
        await tx.order.update({
          where: { id: task.orderId },
          data: {
            status: OrderStatus.DELIVERED,
            deliveredAt: new Date(),
            paymentStatus: PaymentStatus.PAID,
            paidAmount: task.order.totalAmount,
            paymentMode: body.mode,
            ...(feedbackToken ? { feedbackToken } : {}),
          },
        });
      } else if (Array.isArray(body?.items) && body.items.length > 0) {
        const [legacyServices, storeRates] = await Promise.all([
          tx.service.findMany({ where: { tenantId: claims.tenantId, isActive: true } }),
          (tx as any).storeServiceRate
            ?.findMany?.({
              where: { tenantId: claims.tenantId, isVisibleInPos: true },
              include: { category: true, garmentType: true, service: true },
            })
            .catch(() => []) ?? [],
        ]);

        const legacyMap = new Map(legacyServices.map((s) => [s.id, s]));
        const rateMap = new Map((storeRates as any[]).map((r) => [r.id, r]));

        const orderItemsData: Array<{
          tenantId: string;
          orderId: string;
          serviceId: string;
          pricingUnit: 'PIECE' | 'KG';
          quantity: number;
          weightKg: number | null;
          unitPrice: number;
          tagCode: string;
        }> = [];

        let itemsSubtotal = 0;
        let totalWeightKg = 0;

        for (let idx = 0; idx < body.items.length; idx++) {
          const item = body.items[idx];
          let svc = legacyMap.get(item.serviceId);
          const rateRow = !svc ? rateMap.get(item.serviceId) : undefined;
          if (!svc && rateRow) {
            const garmentName = rateRow.garmentType?.name || 'Garment';
            const serviceName = rateRow.service?.name || 'Dry Clean';
            const categoryName = rateRow.category?.name || 'General';
            svc =
              (await tx.service.findFirst({
                where: {
                  tenantId: claims.tenantId,
                  itemName: garmentName,
                  serviceType: serviceName,
                },
              })) ||
              (await tx.service.create({
                data: {
                  tenantId: claims.tenantId,
                  itemName: garmentName,
                  serviceType: serviceName,
                  category: categoryName,
                  pricingUnit: normalizePricingUnit(rateRow.pricingUnit),
                  minWeightKg: rateRow.minWeightKg ? Number(rateRow.minWeightKg) : null,
                  basePrice: Number(rateRow.basePrice ?? 0),
                  isActive: true,
                } as any,
              }));
            legacyMap.set(rateRow.id, svc);
          }
          if (!svc) {
            throw new BadRequestException('Selected service no longer exists.');
          }

          const resolvedUnit = item.pricingUnit
            ? normalizePricingUnit(item.pricingUnit)
            : rateRow?.pricingUnit
              ? normalizePricingUnit(rateRow.pricingUnit)
              : normalizePricingUnit((svc as any).pricingUnit);
          const qty = Math.max(1, Math.round(Number(item.quantity || 1)));
          const unitPrice = rateRow
            ? Number(rateRow.basePrice ?? 0)
            : Number(svc.basePrice ?? 0);

          let lineWeightKg: number | null = null;
          let lineSubtotal = 0;
          if (resolvedUnit === 'KG') {
            const rawW = Number(item.weightKg);
            if (!Number.isFinite(rawW) || rawW <= 0) {
              throw new BadRequestException('Enter weight (> 0 kg) for KG items.');
            }
            const minW = Number(rateRow?.minWeightKg ?? (svc as any).minWeightKg ?? 0);
            lineWeightKg = roundWeightKg(rawW);
            totalWeightKg = roundWeightKg(totalWeightKg + lineWeightKg);
            lineSubtotal = unitPrice * (minW > 0 ? Math.max(rawW, minW) : rawW);
          } else {
            lineSubtotal = unitPrice * qty;
          }

          itemsSubtotal += lineSubtotal;
          orderItemsData.push({
            tenantId: claims.tenantId,
            orderId: task.orderId,
            serviceId: svc.id,
            pricingUnit: resolvedUnit,
            quantity: qty,
            weightKg: lineWeightKg,
            unitPrice,
            tagCode: `${task.order.orderNumber}-${idx + 1}`,
          });
        }

        itemsSubtotal = roundMoney(itemsSubtotal);
        const gstEnabled = Boolean(task.tenant.gstEnabled);
        const gstRate = Math.min(28, Math.max(0, Number(task.tenant.gstRate ?? 18)));
        const gstInclusive = Boolean(task.tenant.gstInclusive);
        let gstAmount = 0;
        let totalAmount = itemsSubtotal;
        if (gstEnabled && gstRate > 0) {
          if (gstInclusive) {
            gstAmount = roundMoney((itemsSubtotal * gstRate) / (100 + gstRate));
            totalAmount = itemsSubtotal;
          } else {
            gstAmount = roundMoney((itemsSubtotal * gstRate) / 100);
            totalAmount = roundMoney(itemsSubtotal + gstAmount);
          }
        }

        await tx.orderItem.deleteMany({ where: { orderId: task.orderId } });
        await tx.orderItem.createMany({ data: orderItemsData });
        await tx.order.update({
          where: { id: task.orderId },
          data: {
            status:
              task.order.status === OrderStatus.RECEIVED
                ? OrderStatus.IN_PROCESS
                : task.order.status,
            gstAmount: new Prisma.Decimal(gstAmount),
            totalAmount: new Prisma.Decimal(totalAmount),
            totalWeightKg: totalWeightKg > 0 ? new Prisma.Decimal(totalWeightKg) : null,
            paymentStatus: totalAmount > 0 ? PaymentStatus.UNPAID : PaymentStatus.PAID,
            ...(body?.notes?.trim() ? { notes: body.notes.trim() } : {}),
          },
        });
        hasInlineItems = true;
      } else if (task.order.status === OrderStatus.RECEIVED) {
        await tx.order.update({
          where: { id: task.orderId },
          data: {
            status: OrderStatus.IN_PROCESS,
            ...(body?.notes?.trim() ? { notes: body.notes.trim() } : {}),
          },
        });
      }

      return { isDrop: drop, billedInline: hasInlineItems };
    });

    runtimeCache.invalidatePrefix(`dispatch:${claims.tenantId}:`);
    runtimeCache.invalidateOrders(claims.tenantId);

    if (isDrop) {
      this.fireWhatsApp(claims.tenantId, claims.orderId, 'PICKUP_COMPLETED');
      this.fireWhatsApp(claims.tenantId, claims.orderId, 'PAYMENT_SUCCESSFUL', true);
    } else {
      this.fireWhatsApp(claims.tenantId, claims.orderId, 'PICKUP_CONFIRMED');
      if (billedInline) {
        this.fireWhatsApp(claims.tenantId, claims.orderId, 'PICKUP_BILL_ESTIMATED', true);
      }
    }

    return { ok: true, completed: true };
  }
}
