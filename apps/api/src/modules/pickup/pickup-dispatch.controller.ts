import {
  BadRequestException,
  Body,
  Controller,
  ForbiddenException,
  Get,
  NotFoundException,
  Optional,
  Param,
  Patch,
  Post,
  Query,
  Req,
  UnauthorizedException,
} from '@nestjs/common';
import {
  DeliveryTaskStatus,
  DeliveryTaskType,
  OrderStatus,
  PaymentStatus,
  PickupInquiryStatus,
  Prisma,
} from '@prisma/client';
import { randomBytes, randomUUID } from 'crypto';
import { PrismaService } from '../../common/prisma/prisma.service';
import { verifyRequestSession } from '../../common/auth/session.util';
import {
  DELIVERY_PARTNER_USERNAME_PREFIX,
  signRiderStopToken,
} from '../../common/auth/rider-stop-token.util';
import { runtimeCache } from '../../common/cache/runtime-cache';
import { hasActiveProSubscription } from '../../common/billing/entitlements.util';
import { R2StorageService } from '../../common/storage/r2.service';
import { OrderWaEvent, WhatsAppWorker } from '../notifications/whatsapp.worker';
import {
  appendOrderProofPhoto,
  mergeOrderNotes,
  mergeTaskNotes,
  sanitizeProofPhotoUrl,
  savePickupProofPhoto,
} from './proof-photo.util';

interface PickupLineItemInput {
  serviceId: string;
  quantity?: number;
  weightKg?: number | null;
  unitPrice?: number;
  pricingUnit?: string;
  itemNotes?: string;
  damagePhotoUrl?: string;
}

interface PickupBillOptions {
  notes?: string;
  expectedDeliveryAt?: string;
  expressDelivery?: boolean;
  expressFee?: number;
  advancePaid?: number;
  advanceMode?: 'CASH' | 'UPI';
  garmentPhotos?: Array<{ url: string; note?: string }>;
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

const TASK_ORDER_INCLUDE = {
  tenant: {
    select: {
      name: true,
      upiVpa: true,
    },
  },
  order: {
    select: {
      id: true,
      orderNumber: true,
      publicToken: true,
      status: true,
      rackLocation: true,
      expressDelivery: true,
      expressFee: true,
      gstAmount: true,
      totalAmount: true,
      paidAmount: true,
      paymentStatus: true,
      paymentMode: true,
      notes: true,
      garmentPhotos: true,
      expectedDeliveryAt: true,
      customer: {
        select: { id: true, name: true, phone: true, address: true },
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
          damagePhotoUrl: true,
          service: {
            select: {
              id: true,
              itemName: true,
              serviceType: true,
              category: true,
              pricingUnit: true,
              minWeightKg: true,
            },
          },
        },
      },
    },
  },
} as const;

@Controller('api/v1/dispatch')
export class PickupDispatchController {
  constructor(
    private readonly prisma: PrismaService,
    @Optional() private readonly r2Storage?: R2StorageService,
  ) {}

  private getSessionUser(req: any): {
    userId: string;
    tenantId: string;
    role: string;
    isDeliveryPartner: boolean;
  } {
    const authHeader = req?.headers?.authorization;
    const claims: any = verifyRequestSession(req, authHeader);
    if (!claims?.tenantId) {
      throw new UnauthorizedException('Store session required.');
    }
    return {
      userId: String(claims.sub || claims.userId || ''),
      tenantId: String(claims.tenantId),
      role: String(claims.role || 'STAFF'),
      isDeliveryPartner:
        String(claims.staffType || '').toUpperCase() === 'DELIVERY_PARTNER',
    };
  }

  private assertStoreDeskAccess(session: { isDeliveryPartner: boolean }): void {
    if (session.isDeliveryPartner) {
      throw new ForbiddenException(
        'Delivery partner accounts can only access the Delivery Run Sheet.',
      );
    }
  }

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

  private async upsertItemsAndEstimateBill(
    tenantId: string,
    order: {
      id: string;
      orderNumber: string;
      paidAmount: any;
      paymentMode?: string | null;
      status: OrderStatus;
    },
    rawItems: PickupLineItemInput[],
    opts: PickupBillOptions = {},
  ) {
    if (!Array.isArray(rawItems) || rawItems.length === 0) {
      throw new BadRequestException('Select at least one garment item to estimate the bill.');
    }

    const [tenant, legacyServices, storeRates] = await Promise.all([
      this.prisma.tenant.findUnique({ where: { id: tenantId } }),
      this.prisma.service.findMany({ where: { tenantId } }),
      (this.prisma as any).storeServiceRate
        ?.findMany?.({
          where: { tenantId, isVisibleInPos: true },
          include: { category: true, garmentType: true, service: true },
        })
        .catch(() => []) ?? [],
    ]);

    if (!tenant) throw new NotFoundException('Store not found.');

    const planTier = String((tenant as any)?.planTier || 'TRIAL').toUpperCase();
    const allowConditionPhotos = planTier !== 'STARTER';

    const legacyMap = new Map(legacyServices.map((s) => [s.id, s]));
    const legacyByNameKey = new Map(
      legacyServices.map((s) => [
        `${String(s.itemName || '').trim().toLowerCase()}::${String(s.serviceType || '').trim().toLowerCase()}`,
        s,
      ]),
    );
    const rateMap = new Map((storeRates as any[]).map((r) => [r.id, r]));

    const orderItemsData: Array<{
      tenantId: string;
      serviceId: string;
      pricingUnit: 'PIECE' | 'KG';
      quantity: number;
      weightKg: number | null;
      unitPrice: number;
      tagCode: string;
      itemNotes?: string;
      damagePhotoUrl?: string;
    }> = [];

    let itemsSubtotal = 0;
    let totalWeightKg = 0;
    let hasExpressItem = false;

    for (let idx = 0; idx < rawItems.length; idx++) {
      const item = rawItems[idx];
      let svc = legacyMap.get(item.serviceId);
      const rateRow = !svc ? rateMap.get(item.serviceId) : undefined;

      if (!svc && rateRow) {
        const garmentName = rateRow.garmentType?.name || 'Garment';
        const serviceName = rateRow.service?.name || 'Dry Clean';
        const categoryName = rateRow.category?.name || 'General';
        const ratePrice = Number(rateRow.basePrice ?? 0);
        const rateUnit = normalizePricingUnit(rateRow.pricingUnit);
        const rateMinWeight =
          rateRow.minWeightKg !== undefined && rateRow.minWeightKg !== null
            ? Number(rateRow.minWeightKg)
            : null;
        const nameKey = `${garmentName.trim().toLowerCase()}::${serviceName.trim().toLowerCase()}`;

        svc =
          legacyByNameKey.get(nameKey) ||
          (await this.prisma.service.create({
            data: {
              tenantId,
              itemName: garmentName,
              serviceType: serviceName,
              category: categoryName,
              pricingUnit: rateUnit,
              minWeightKg: rateMinWeight,
              basePrice: ratePrice,
              isActive: true,
            } as any,
          }));
        legacyMap.set(rateRow.id, svc);
        legacyByNameKey.set(nameKey, svc);
      }

      if (!svc) {
        throw new BadRequestException('One or more selected services no longer exist.');
      }

      const resolvedUnit: 'PIECE' | 'KG' = item.pricingUnit
        ? normalizePricingUnit(item.pricingUnit)
        : rateRow?.pricingUnit
          ? normalizePricingUnit(rateRow.pricingUnit)
          : normalizePricingUnit((svc as any).pricingUnit);

      const qty = Math.max(1, Math.round(Number(item.quantity || 1)));
      if ((item.itemNotes || '').toLowerCase().includes('express')) {
        hasExpressItem = true;
      }

      const fallbackPrice = rateRow
        ? Number(rateRow.basePrice ?? 0)
        : Number(svc.basePrice ?? 0);
      const unitPrice =
        item.unitPrice !== undefined && !Number.isNaN(Number(item.unitPrice))
          ? Math.max(0, Number(item.unitPrice))
          : fallbackPrice;

      let lineWeightKg: number | null = null;
      let lineSubtotal = 0;

      if (resolvedUnit === 'KG') {
        const rawWeight = Number(item.weightKg);
        if (!Number.isFinite(rawWeight) || rawWeight <= 0) {
          throw new BadRequestException('Enter weight (> 0 kg) for weight-based items.');
        }
        const minW = Number(rateRow?.minWeightKg ?? (svc as any).minWeightKg ?? 0);
        const billableWeight = minW > 0 ? Math.max(rawWeight, minW) : rawWeight;
        lineWeightKg = roundWeightKg(rawWeight);
        totalWeightKg = roundWeightKg(totalWeightKg + lineWeightKg);
        lineSubtotal = unitPrice * billableWeight;
      } else {
        lineSubtotal = unitPrice * qty;
      }

      itemsSubtotal += lineSubtotal;
      orderItemsData.push({
        tenantId,
        serviceId: svc.id,
        pricingUnit: resolvedUnit,
        quantity: qty,
        weightKg: lineWeightKg,
        unitPrice,
        tagCode: `${order.orderNumber}-${idx + 1}`,
        ...(item.itemNotes?.trim() ? { itemNotes: item.itemNotes.trim() } : {}),
        ...(allowConditionPhotos && item.damagePhotoUrl?.trim()
          ? { damagePhotoUrl: item.damagePhotoUrl.trim() }
          : {}),
      });
    }

    itemsSubtotal = roundMoney(itemsSubtotal);

    const isExpress = Boolean(opts.expressDelivery) || hasExpressItem;
    const totalPieces = orderItemsData.reduce((sum, item) => sum + item.quantity, 0);
    const expressSlabs = totalPieces > 0 ? Math.ceil(totalPieces / 10) : 0;
    const configuredExpressFee = Math.max(0, Number((tenant as any).expressFee ?? 40));
    const expressFee = isExpress ? configuredExpressFee * expressSlabs : 0;

    const preTaxAmount = roundMoney(itemsSubtotal + expressFee);
    const gstEnabled = Boolean((tenant as any).gstEnabled);
    const gstRate = Math.min(28, Math.max(0, Number((tenant as any).gstRate ?? 18)));
    const gstInclusive = Boolean((tenant as any).gstInclusive);

    let gstAmount = 0;
    let totalAmount = preTaxAmount;
    if (gstEnabled && gstRate > 0 && preTaxAmount > 0) {
      if (gstInclusive) {
        gstAmount = roundMoney(preTaxAmount - preTaxAmount / (1 + gstRate / 100));
        totalAmount = preTaxAmount;
      } else {
        gstAmount = roundMoney((preTaxAmount * gstRate) / 100);
        totalAmount = roundMoney(preTaxAmount + gstAmount);
      }
    }

    const sanitizedPhotos =
      allowConditionPhotos && Array.isArray(opts.garmentPhotos)
        ? opts.garmentPhotos
            .filter((p) => p && typeof p.url === 'string' && p.url.trim().length > 0)
            .slice(0, 8)
            .map((p) => ({
              url: p.url.trim(),
              note: (p.note || '').trim() || undefined,
              uploadedAt: new Date().toISOString(),
            }))
        : undefined;

    const rawPaid =
      opts.advancePaid !== undefined
        ? Number(opts.advancePaid || 0)
        : Number(order.paidAmount || 0);
    const paidAmount = Math.min(totalAmount, Math.max(0, Number.isFinite(rawPaid) ? rawPaid : 0));
    const paymentStatus: PaymentStatus =
      paidAmount >= totalAmount && totalAmount > 0
        ? PaymentStatus.PAID
        : paidAmount > 0
          ? PaymentStatus.PARTIAL
          : PaymentStatus.UNPAID;

    const nextPaymentMode =
      paidAmount > 0
        ? opts.advanceMode === 'UPI' || opts.advanceMode === 'CASH'
          ? opts.advanceMode
          : order.paymentMode || 'CASH'
        : null;

    const nextExpected =
      opts.expectedDeliveryAt && !Number.isNaN(new Date(opts.expectedDeliveryAt).getTime())
        ? new Date(opts.expectedDeliveryAt)
        : undefined;

    // Single atomic nested write — avoids long-lived interactive transactions over PgBouncer pooler
    return this.prisma.order.update({
      where: { id: order.id },
      data: {
        status: order.status === OrderStatus.RECEIVED ? OrderStatus.IN_PROCESS : order.status,
        expressDelivery: isExpress,
        expressFee: new Prisma.Decimal(expressFee),
        gstAmount: new Prisma.Decimal(gstAmount),
        totalAmount: new Prisma.Decimal(totalAmount),
        totalWeightKg: totalWeightKg > 0 ? new Prisma.Decimal(totalWeightKg) : null,
        paidAmount: new Prisma.Decimal(paidAmount),
        paymentStatus,
        paymentMode: nextPaymentMode,
        ...(sanitizedPhotos !== undefined ? { garmentPhotos: sanitizedPhotos as any } : {}),
        ...(opts.notes !== undefined ? { notes: opts.notes.trim() || null } : {}),
        ...(nextExpected ? { expectedDeliveryAt: nextExpected } : {}),
        items: {
          deleteMany: {},
          create: orderItemsData,
        },
      } as any,
      select: TASK_ORDER_INCLUDE.order.select,
    });
  }

  @Get('catalog')
  async getDispatchCatalog(@Req() req: any) {
    const { tenantId } = this.getSessionUser(req);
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

  @Get('partners')
  async listDeliveryPartners(@Req() req: any) {
    const session = this.getSessionUser(req);
    this.assertStoreDeskAccess(session);
    return this.prisma.user.findMany({
      where: {
        tenantId: session.tenantId,
        role: 'STAFF',
        isActive: true,
        username: { startsWith: DELIVERY_PARTNER_USERNAME_PREFIX },
      },
      select: { id: true, name: true, phone: true },
      orderBy: { name: 'asc' },
    });
  }

  @Patch('tasks/:id/assign')
  async assignTaskPartner(
    @Req() req: any,
    @Param('id') id: string,
    @Body() body: { riderId?: string | null },
  ) {
    const session = this.getSessionUser(req);
    this.assertStoreDeskAccess(session);

    const task = await this.prisma.deliveryTask.findFirst({
      where: { id, tenantId: session.tenantId },
    });
    if (!task) throw new NotFoundException('Delivery task not found.');

    const nextRiderId = body?.riderId ? String(body.riderId).trim() : null;
    if (nextRiderId) {
      const partner = await this.prisma.user.findFirst({
        where: {
          id: nextRiderId,
          tenantId: session.tenantId,
          isActive: true,
        },
        select: { id: true },
      });
      if (!partner) {
        throw new BadRequestException('Selected delivery partner was not found.');
      }
    }

    const updated = await this.prisma.deliveryTask.update({
      where: { id: task.id },
      data: {
        riderId: nextRiderId,
        ...(nextRiderId && task.status === DeliveryTaskStatus.PENDING
          ? { status: DeliveryTaskStatus.ASSIGNED }
          : !nextRiderId && task.status === DeliveryTaskStatus.ASSIGNED
            ? { status: DeliveryTaskStatus.PENDING }
            : {}),
      },
      include: TASK_ORDER_INCLUDE,
    });
    runtimeCache.invalidatePrefix(`dispatch:${session.tenantId}:`);
    return updated;
  }

  @Post('tasks/:id/share-link')
  async createSingleStopShareLink(@Req() req: any, @Param('id') id: string) {
    const session = this.getSessionUser(req);
    this.assertStoreDeskAccess(session);

    const task = await this.prisma.deliveryTask.findFirst({
      where: { id, tenantId: session.tenantId },
      include: { order: { select: { id: true, orderNumber: true } } },
    });
    if (!task) throw new NotFoundException('Delivery task not found.');
    if (
      task.status === DeliveryTaskStatus.COMPLETED ||
      task.status === DeliveryTaskStatus.FAILED
    ) {
      throw new BadRequestException(`Cannot share a stop that is already ${task.status}.`);
    }

    const { token, expiresAt } = signRiderStopToken({
      taskId: task.id,
      tenantId: session.tenantId,
      orderId: task.orderId,
    });

    const publicBase = (process.env.APP_PUBLIC_URL || 'https://vastradesk.co.in')
      .trim()
      .replace(/\/$/, '');

    return {
      token,
      url: `${publicBase}/rider/stop/${encodeURIComponent(token)}`,
      path: `/rider/stop/${encodeURIComponent(token)}`,
      expiresAt,
      orderNumber: task.order.orderNumber,
    };
  }

  @Get('inquiries')
  async listInquiries(
    @Req() req: any,
    @Query('status') status?: PickupInquiryStatus,
  ) {
    const session = this.getSessionUser(req);
    this.assertStoreDeskAccess(session);
    const { tenantId } = session;
    const cacheKey = `dispatch:${tenantId}:inquiries:${status || 'ALL'}`;
    return runtimeCache.getOrLoad(cacheKey, 15_000, () =>
      this.prisma.pickupInquiry.findMany({
        where: {
          tenantId,
          ...(status ? { status } : {}),
        },
        include: {
          order: {
            select: {
              id: true,
              orderNumber: true,
              publicToken: true,
              status: true,
              totalAmount: true,
              paidAmount: true,
              paymentStatus: true,
              deliveryTasks: {
                orderBy: { createdAt: 'asc' },
                select: { id: true, type: true, status: true, slotWindow: true },
              },
              items: { select: { id: true, quantity: true } },
            },
          },
        },
        orderBy: { createdAt: 'desc' },
      }),
    );
  }

  @Post('inquiries/:id/approve')
  async approveInquiry(
    @Req() req: any,
    @Param('id') id: string,
    @Body() body: { riderId?: string; turnaroundDays?: number },
  ) {
    const session = this.getSessionUser(req);
    this.assertStoreDeskAccess(session);
    const { tenantId } = session;
    const turnaroundDays =
      typeof body?.turnaroundDays === 'number' && body.turnaroundDays > 0
        ? Math.min(body.turnaroundDays, 30)
        : 2;

    const result = await this.prisma.$transaction(async (tx) => {
      const inquiry = await tx.pickupInquiry.findFirst({
        where: { id, tenantId },
      });

      if (!inquiry) {
        throw new NotFoundException('Pickup request not found.');
      }
      if (inquiry.status !== PickupInquiryStatus.PENDING) {
        throw new BadRequestException(`Request is already ${inquiry.status}.`);
      }

      let customer = await tx.customer.findFirst({
        where: { tenantId, phone: inquiry.customerPhone },
      });

      if (!customer) {
        customer = await tx.customer.create({
          data: {
            tenantId,
            name: inquiry.customerName,
            phone: inquiry.customerPhone,
            address: inquiry.addressLine,
          },
        });
      } else if (!customer.address) {
        customer = await tx.customer.update({
          where: { id: customer.id },
          data: { address: inquiry.addressLine },
        });
      }

      const tenant = await tx.tenant.update({
        where: { id: tenantId },
        data: { lastOrderSeq: { increment: 1 } },
        select: { lastOrderSeq: true },
      });

      const orderNumber = `PK-${String(tenant.lastOrderSeq).padStart(5, '0')}`;
      const expectedDeliveryAt = new Date(
        inquiry.preferredDate.getTime() + turnaroundDays * 24 * 60 * 60 * 1000,
      );

      const order = await tx.order.create({
        data: {
          tenantId,
          customerId: customer.id,
          orderNumber,
          publicToken: randomUUID().replace(/-/g, '').slice(0, 16),
          status: OrderStatus.RECEIVED,
          paymentStatus: PaymentStatus.UNPAID,
          totalAmount: new Prisma.Decimal(0),
          paidAmount: new Prisma.Decimal(0),
          notes: inquiry.notes || `Doorstep pickup (${inquiry.slotWindow})`,
          expectedDeliveryAt,
        },
      });

      const task = await tx.deliveryTask.create({
        data: {
          tenantId,
          orderId: order.id,
          type: DeliveryTaskType.PICKUP,
          status: body?.riderId
            ? DeliveryTaskStatus.ASSIGNED
            : DeliveryTaskStatus.PENDING,
          riderId: body?.riderId || null,
          addressLine: inquiry.addressLine,
          pincode: inquiry.pincode,
          slotDate: inquiry.preferredDate,
          slotWindow: inquiry.slotWindow,
          notes: inquiry.landmark ? `Landmark: ${inquiry.landmark}` : null,
        },
      });

      const updatedInquiry = await tx.pickupInquiry.update({
        where: { id: inquiry.id },
        data: {
          status: PickupInquiryStatus.APPROVED,
          orderId: order.id,
        },
      });

      return { inquiry: updatedInquiry, order, task };
    });

    runtimeCache.invalidatePrefix(`dispatch:${tenantId}:`);
    runtimeCache.invalidateOrders(tenantId);

    // Step 3: Automatically alert customer on WhatsApp with live tracking link
    this.fireWhatsApp(tenantId, result.order.id, 'PICKUP_REQUEST_ACCEPTED');

    return result;
  }

  @Patch('inquiries/:id/reject')
  async rejectInquiry(
    @Req() req: any,
    @Param('id') id: string,
    @Body() body: { reason?: string },
  ) {
    const session = this.getSessionUser(req);
    this.assertStoreDeskAccess(session);
    const { tenantId } = session;
    const inquiry = await this.prisma.pickupInquiry.findFirst({
      where: { id, tenantId },
    });

    if (!inquiry) {
      throw new NotFoundException('Pickup request not found.');
    }
    if (inquiry.status !== PickupInquiryStatus.PENDING) {
      throw new BadRequestException(`Request is already ${inquiry.status}.`);
    }

    const updated = await this.prisma.pickupInquiry.update({
      where: { id: inquiry.id },
      data: {
        status: PickupInquiryStatus.REJECTED,
        rejectionReason: body?.reason?.trim() || 'Slot unavailable',
      },
    });
    runtimeCache.invalidatePrefix(`dispatch:${tenantId}:`);
    return updated;
  }

  @Get('tasks')
  async listTasks(
    @Req() req: any,
    @Query('status') status?: DeliveryTaskStatus,
    @Query('riderId') riderId?: string,
  ) {
    const session = this.getSessionUser(req);
    const { tenantId } = session;
    const scopeKey = session.isDeliveryPartner
      ? `dp:${session.userId}`
      : riderId || 'ALL';
    const cacheKey = `dispatch:${tenantId}:tasks:${status || 'ALL'}:${scopeKey}`;
    return runtimeCache.getOrLoad(cacheKey, 15_000, () =>
      this.prisma.deliveryTask.findMany({
        where: {
          tenantId,
          ...(status ? { status } : {}),
          ...(session.isDeliveryPartner
            ? { OR: [{ riderId: session.userId }, { riderId: null }] }
            : riderId
              ? { riderId }
              : {}),
        },
        include: TASK_ORDER_INCLUDE,
        orderBy: [{ slotDate: 'asc' }, { createdAt: 'desc' }],
      }),
    );
  }

  // Step 5 & 9: Rider marks heading out (EN_ROUTE) for either PICKUP or DROP
  @Patch('tasks/:id/en-route')
  async markTaskEnRoute(@Req() req: any, @Param('id') id: string) {
    const session = this.getSessionUser(req);
    const { tenantId } = session;
    const task = await this.prisma.deliveryTask.findFirst({
      where: { id, tenantId },
    });
    if (!task) {
      throw new NotFoundException('Delivery task not found.');
    }
    if (session.isDeliveryPartner && task.riderId && task.riderId !== session.userId) {
      throw new ForbiddenException('This stop is assigned to another delivery partner.');
    }
    if (task.status === DeliveryTaskStatus.COMPLETED || task.status === DeliveryTaskStatus.FAILED) {
      throw new BadRequestException(`Task is already ${task.status}.`);
    }

    const updated = await this.prisma.deliveryTask.update({
      where: { id: task.id },
      data: { status: DeliveryTaskStatus.EN_ROUTE },
      include: TASK_ORDER_INCLUDE,
    });

    runtimeCache.invalidatePrefix(`dispatch:${tenantId}:`);
    runtimeCache.invalidateOrders(tenantId);

    const enRouteEvent: OrderWaEvent =
      task.type === DeliveryTaskType.DROP
        ? 'DROP_PARTNER_EN_ROUTE'
        : 'PICKUP_PARTNER_EN_ROUTE';
    this.fireWhatsApp(tenantId, task.orderId, enRouteEvent, true);
    return updated;
  }

  // Hydrate Counter Billing (POS) with an existing doorstep pickup order
  @Get('orders/:orderId')
  async getPickupOrderForBilling(@Req() req: any, @Param('orderId') orderId: string) {
    const session = this.getSessionUser(req);
    this.assertStoreDeskAccess(session);
    const order = await this.prisma.order.findFirst({
      where: { id: orderId, tenantId: session.tenantId },
      select: {
        ...TASK_ORDER_INCLUDE.order.select,
        deliveryTasks: {
          orderBy: { createdAt: 'asc' },
          select: {
            id: true,
            type: true,
            status: true,
            addressLine: true,
            pincode: true,
            slotWindow: true,
            slotDate: true,
            notes: true,
            proofPhotoKey: true,
          },
        },
        pickupInquiry: {
          select: {
            id: true,
            addressLine: true,
            pincode: true,
            landmark: true,
            slotWindow: true,
            preferredDate: true,
          },
        },
      },
    });
    if (!order) {
      throw new NotFoundException('Pickup order not found.');
    }
    return order;
  }

  // Step 6 & 7: Store Owner updates collected garments & estimates bill from Counter Billing (POS)
  @Patch('orders/:orderId/items')
  async updatePickupOrderItems(
    @Req() req: any,
    @Param('orderId') orderId: string,
    @Body()
    body: {
      items?: PickupLineItemInput[];
      notes?: string;
      expectedDeliveryAt?: string;
      expressDelivery?: boolean;
      expressFee?: number;
      advancePaid?: number;
      advanceMode?: 'CASH' | 'UPI';
      garmentPhotos?: Array<{ url: string; note?: string }>;
    },
  ) {
    const session = this.getSessionUser(req);
    this.assertStoreDeskAccess(session);
    const { tenantId } = session;
    const existing = await this.prisma.order.findFirst({
      where: { id: orderId, tenantId },
      include: { deliveryTasks: true },
    });
    if (!existing) {
      throw new NotFoundException('Order not found.');
    }
    if (
      existing.status === OrderStatus.DELIVERED ||
      existing.status === OrderStatus.CANCELLED
    ) {
      throw new BadRequestException(
        `Cannot modify items for an order that is already ${existing.status}.`,
      );
    }

    const updatedOrder = await this.upsertItemsAndEstimateBill(
      tenantId,
      existing,
      body?.items || [],
      {
        notes: body?.notes,
        expectedDeliveryAt: body?.expectedDeliveryAt,
        expressDelivery: body?.expressDelivery,
        expressFee: body?.expressFee,
        advancePaid: body?.advancePaid,
        advanceMode: body?.advanceMode,
        garmentPhotos: body?.garmentPhotos,
      },
    );

    runtimeCache.invalidatePrefix(`dispatch:${tenantId}:`);
    runtimeCache.invalidateOrders(tenantId);

    // Step 7: Automatically send estimated bill alert on WhatsApp
    this.fireWhatsApp(tenantId, updatedOrder.id, 'PICKUP_BILL_GENERATED', true);

    return updatedOrder;
  }

  // Step 8: Store Owner marks pickup order Ready for Drop (strictly gated) & auto-queues Rider DROP task
  @Patch('orders/:orderId/ready')
  async markPickupOrderReadyForDrop(
    @Req() req: any,
    @Param('orderId') orderId: string,
    @Body() body: { rackLocation?: string; slotWindow?: string; notes?: string },
  ) {
    const session = this.getSessionUser(req);
    this.assertStoreDeskAccess(session);
    const { tenantId } = session;

    const result = await this.prisma.$transaction(async (tx) => {
      const order = await tx.order.findFirst({
        where: { id: orderId, tenantId },
        include: {
          customer: { select: { name: true, phone: true, address: true } },
          items: { select: { id: true } },
          pickupInquiry: { select: { addressLine: true, pincode: true } },
          deliveryTasks: { orderBy: { createdAt: 'asc' } },
        },
      });

      if (!order) {
        throw new NotFoundException('Order not found.');
      }
      if (order.status === OrderStatus.DELIVERED || order.status === OrderStatus.CANCELLED) {
        throw new BadRequestException(`Order is already ${order.status}.`);
      }

      const pickupTask = order.deliveryTasks.find((t) => t.type === DeliveryTaskType.PICKUP);
      if (pickupTask && pickupTask.status !== DeliveryTaskStatus.COMPLETED) {
        throw new BadRequestException(
          'Rider must mark the laundry bag as picked up before marking this order Ready for Drop.',
        );
      }

      if (order.items.length === 0 || Number(order.totalAmount || 0) <= 0) {
        throw new BadRequestException(
          'Add collected garments and estimate the bill before marking Ready for Drop.',
        );
      }

      const updatedOrder = await tx.order.update({
        where: { id: order.id },
        data: {
          status: OrderStatus.READY,
          ...(body?.rackLocation !== undefined
            ? { rackLocation: body.rackLocation.trim() || null }
            : {}),
        },
        select: TASK_ORDER_INCLUDE.order.select,
      });

      let dropTask = order.deliveryTasks.find(
        (t) =>
          t.type === DeliveryTaskType.DROP && t.status !== DeliveryTaskStatus.FAILED,
      );

      if (!dropTask) {
        const rawSlot = String(body?.slotWindow || 'EVENING').trim().toUpperCase();
        const slotWindow = ['MORNING', 'AFTERNOON', 'EVENING'].includes(rawSlot)
          ? rawSlot
          : 'EVENING';
        dropTask = await tx.deliveryTask.create({
          data: {
            tenantId,
            orderId: order.id,
            type: DeliveryTaskType.DROP,
            status: DeliveryTaskStatus.PENDING,
            addressLine:
              pickupTask?.addressLine ||
              order.pickupInquiry?.addressLine ||
              order.customer.address ||
              'Customer doorstep',
            pincode: pickupTask?.pincode || order.pickupInquiry?.pincode || '000000',
            slotDate: new Date(),
            slotWindow,
            notes: body?.notes?.trim() || null,
          },
        });
      }

      return { order: updatedOrder, dropTask };
    });

    runtimeCache.invalidatePrefix(`dispatch:${tenantId}:`);
    runtimeCache.invalidateOrders(tenantId);

    // Step 8: Automatically notify customer Ready for Drop on WhatsApp
    this.fireWhatsApp(tenantId, result.order.id, 'DROP_READY');

    return result;
  }

  @Post('tasks/drop')
  async scheduleDropTask(
    @Req() req: any,
    @Body()
    body: {
      orderId?: string;
      addressLine?: string;
      pincode?: string;
      slotDate?: string;
      slotWindow?: string;
      riderId?: string;
      notes?: string;
    },
  ) {
    const session = this.getSessionUser(req);
    this.assertStoreDeskAccess(session);
    const { tenantId } = session;
    const orderId = String(body?.orderId || '').trim();
    if (!orderId) {
      throw new BadRequestException('orderId is required to schedule a drop.');
    }

    const order = await this.prisma.order.findFirst({
      where: { id: orderId, tenantId },
      include: {
        customer: { select: { name: true, phone: true, address: true } },
        items: { select: { id: true } },
        deliveryTasks: { orderBy: { createdAt: 'desc' } },
      },
    });
    if (!order) {
      throw new NotFoundException('Order not found.');
    }
    if (
      order.status === OrderStatus.DELIVERED ||
      order.status === OrderStatus.CANCELLED
    ) {
      throw new BadRequestException(
        `Cannot schedule drop for an order that is already ${order.status}.`,
      );
    }

    const pickupTask = order.deliveryTasks.find(
      (t) => t.type === DeliveryTaskType.PICKUP,
    );
    if (pickupTask && pickupTask.status !== DeliveryTaskStatus.COMPLETED) {
      throw new BadRequestException(
        'Complete bag pickup before scheduling doorstep drop.',
      );
    }
    if (order.items.length === 0 || Number(order.totalAmount || 0) <= 0) {
      throw new BadRequestException(
        'Add collected garments and estimate the bill before scheduling doorstep drop.',
      );
    }

    const existingDrop = order.deliveryTasks.find(
      (t) =>
        t.type === DeliveryTaskType.DROP &&
        t.status !== DeliveryTaskStatus.COMPLETED &&
        t.status !== DeliveryTaskStatus.FAILED,
    );
    if (existingDrop) {
      throw new BadRequestException(
        'A doorstep drop task is already scheduled for this order.',
      );
    }

    const addressLine =
      String(body?.addressLine || '').trim() ||
      pickupTask?.addressLine ||
      order.customer.address ||
      '';
    if (!addressLine) {
      throw new BadRequestException(
        'Customer delivery address is required to schedule a drop.',
      );
    }

    const rawPin =
      String(body?.pincode || '').replace(/\D/g, '').slice(0, 6) ||
      pickupTask?.pincode ||
      '';
    const pincode = /^\d{6}$/.test(rawPin) ? rawPin : '000000';

    const parsedDate = body?.slotDate ? new Date(body.slotDate) : new Date();
    const slotDate = Number.isNaN(parsedDate.getTime()) ? new Date() : parsedDate;
    const rawSlot = String(body?.slotWindow || 'EVENING').trim().toUpperCase();
    const slotWindow = ['MORNING', 'AFTERNOON', 'EVENING'].includes(rawSlot)
      ? rawSlot
      : 'EVENING';

    const created = await this.prisma.$transaction(async (tx) => {
      if (order.status !== OrderStatus.READY) {
        await tx.order.update({
          where: { id: order.id },
          data: { status: OrderStatus.READY },
        });
      }
      return tx.deliveryTask.create({
        data: {
          tenantId,
          orderId: order.id,
          type: DeliveryTaskType.DROP,
          status: body?.riderId
            ? DeliveryTaskStatus.ASSIGNED
            : DeliveryTaskStatus.PENDING,
          riderId: body?.riderId || null,
          addressLine,
          pincode,
          slotDate,
          slotWindow,
          notes: body?.notes?.trim() || null,
        },
        include: TASK_ORDER_INCLUDE,
      });
    });

    runtimeCache.invalidatePrefix(`dispatch:${tenantId}:`);
    runtimeCache.invalidateOrders(tenantId);
    this.fireWhatsApp(tenantId, order.id, 'DROP_READY');
    return created;
  }

  // Upload proof photo (laundry bag / items collected at doorstep) for a delivery task
  @Post('tasks/:id/proof-photo')
  async uploadTaskProofPhoto(
    @Req() req: any,
    @Param('id') id: string,
    @Body() body: { dataUrl?: string; fileName?: string },
  ) {
    const session = this.getSessionUser(req);
    const { tenantId } = session;

    const task = await this.prisma.deliveryTask.findFirst({
      where: { id, tenantId },
    });
    if (!task) {
      throw new NotFoundException('Delivery task not found.');
    }
    if (session.isDeliveryPartner && task.riderId && task.riderId !== session.userId) {
      throw new ForbiddenException('This stop is assigned to another delivery partner.');
    }
    if (
      task.status === DeliveryTaskStatus.COMPLETED ||
      task.status === DeliveryTaskStatus.FAILED
    ) {
      throw new BadRequestException('Cannot upload proof for a completed stop.');
    }

    const uploaded = await savePickupProofPhoto({
      prisma: this.prisma,
      r2Storage: this.r2Storage,
      req,
      tenantId,
      dataUrl: body?.dataUrl,
      fileName: body?.fileName || `pickup-${task.id.slice(0, 8)}.jpg`,
    });

    await this.prisma.deliveryTask.update({
      where: { id: task.id },
      data: { proofPhotoKey: uploaded.url },
    });

    runtimeCache.invalidatePrefix(`dispatch:${tenantId}:`);
    return uploaded;
  }

  // Step 6 (PICKUP collected by delivery partner; store bills at counter) & Step 9-10 (DROP complete + UPI/Cash)
  @Patch('tasks/:id/deliver')
  async completeDelivery(
    @Req() req: any,
    @Param('id') id: string,
    @Body()
    body: {
      mode?: 'UPI' | 'CASH';
      proofPhotoKey?: string;
      proofPhotoUrl?: string;
      notes?: string;
    },
  ) {
    const session = this.getSessionUser(req);
    const { tenantId } = session;

    const { updatedTask, isDrop } = await this.prisma.$transaction(
      async (tx) => {
        const task = await tx.deliveryTask.findFirst({
          where: { id, tenantId },
          include: { order: true, tenant: true },
        });

        if (!task) {
          throw new NotFoundException('Delivery task not found.');
        }
        if (session.isDeliveryPartner && task.riderId && task.riderId !== session.userId) {
          throw new ForbiddenException('This stop is assigned to another delivery partner.');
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
            'Payment mode (UPI or CASH) is required to complete a drop task.',
          );
        }

        const cleanNote = String(body?.notes || '').trim();
        const proofUrl =
          sanitizeProofPhotoUrl(body?.proofPhotoUrl || body?.proofPhotoKey) ||
          sanitizeProofPhotoUrl(task.proofPhotoKey);

        const nextTask = await tx.deliveryTask.update({
          where: { id: task.id },
          data: {
            status: DeliveryTaskStatus.COMPLETED,
            proofPhotoKey: proofUrl || task.proofPhotoKey,
            ...(cleanNote ? { notes: mergeTaskNotes(task.notes, cleanNote) } : {}),
            collectedMode: drop ? body.mode : null,
            collectedAt: drop ? new Date() : null,
          },
          include: TASK_ORDER_INCLUDE,
        });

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
        } else {
          // PICKUP completed: move order to IN_PROCESS & attach collection proof/notes for store desk
          const nextGarmentPhotos = appendOrderProofPhoto(
            (task.order as any).garmentPhotos,
            proofUrl,
            cleanNote,
          );
          await tx.order.update({
            where: { id: task.orderId },
            data: {
              ...(task.order.status === OrderStatus.RECEIVED
                ? { status: OrderStatus.IN_PROCESS }
                : {}),
              ...(cleanNote
                ? { notes: mergeOrderNotes(task.order.notes, cleanNote) }
                : {}),
              ...(nextGarmentPhotos ? { garmentPhotos: nextGarmentPhotos as any } : {}),
            } as any,
          });
        }

        return { updatedTask: nextTask, isDrop: drop };
      },
    );

    runtimeCache.invalidatePrefix(`dispatch:${tenantId}:`);
    runtimeCache.invalidateOrders(tenantId);

    if (isDrop) {
      this.fireWhatsApp(tenantId, updatedTask.orderId, 'DROP_COMPLETED');
      this.fireWhatsApp(tenantId, updatedTask.orderId, 'PAYMENT_SUCCESSFUL', true);
    } else {
      this.fireWhatsApp(tenantId, updatedTask.orderId, 'PICKUP_COLLECTED');
    }

    return updatedTask;
  }
}
