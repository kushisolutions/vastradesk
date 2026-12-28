import {
  Controller,
  Get,
  Post,
  Patch,
  Body,
  Param,
  Query,
  Req,
  Headers,
  Inject,
  Optional,
  BadRequestException,
  ForbiddenException,
  NotFoundException,
  HttpException,
  HttpStatus,
} from '@nestjs/common';
import { randomBytes, randomUUID } from 'crypto';
import { PrismaService } from '../../common/prisma/prisma.service';
import { EVENT_BUS } from '../../common/events/event-bus.interface';
import { WhatsAppWorker, OrderWaEvent } from '../notifications/whatsapp.worker';
import { verifyRequestSession } from '../../common/auth/session.util';
import { runtimeCache } from '../../common/cache/runtime-cache';
import { R2StorageService } from '../../common/storage/r2.service';
import { hasActiveProSubscription } from '../../common/billing/entitlements.util';
import { CustomerHistoryService } from './customer-history.service';

function toIstDateKey(value: Date | string): string {
  const d = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(d.getTime())) {
    return new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
  }
  return d.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
}

function getIstDayBounds(dateKey: string): { start: Date; end: Date } {
  const start = new Date(`${dateKey}T00:00:00.000+05:30`);
  const end = new Date(`${dateKey}T23:59:59.999+05:30`);
  return { start, end };
}

function addDaysToDateKey(baseKey: string, days: number): string {
  const dt = new Date(`${baseKey}T12:00:00.000+05:30`);
  dt.setDate(dt.getDate() + days);
  return toIstDateKey(dt);
}

function normalizeIndianMobile(raw: string): string {
  const digits = (raw || '').replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('91')) return digits.slice(2);
  if (digits.length === 11 && digits.startsWith('0')) return digits.slice(1);
  return digits;
}

function normalizePricingUnit(raw?: string): 'PIECE' | 'KG' {
  return String(raw || '').trim().toUpperCase() === 'KG' ? 'KG' : 'PIECE';
}

function roundMoney(value: number): number {
  return Number(value.toFixed(2));
}

function roundWeightKg(value: number): number {
  return Number(value.toFixed(2));
}

function attachTotalWeightKg<T extends { items?: Array<{ weightKg?: any }> }>(order: T) {
  const sum = (order.items || []).reduce(
    (acc, item) => acc + (Number.isFinite(Number(item?.weightKg)) ? Number(item.weightKg) : 0),
    0,
  );
  return {
    ...order,
    totalWeightKg: sum > 0 ? roundWeightKg(sum) : null,
  };
}

const ORDER_LIST_SELECT = {
  id: true,
  tenantId: true,
  customerId: true,
  orderNumber: true,
  publicToken: true,
  feedbackToken: true,
  status: true,
  rackLocation: true,
  expressDelivery: true,
  expressFee: true,
  gstAmount: true,
  totalAmount: true,
  paidAmount: true,
  paymentStatus: true,
  paymentMode: true,
  garmentPhotos: true,
  expectedDeliveryAt: true,
  deliveredAt: true,
  createdAt: true,
  customer: {
    select: {
      id: true,
      name: true,
      phone: true,
    },
  },
  deliveryTasks: {
    orderBy: { createdAt: 'asc' },
    select: {
      id: true,
      type: true,
      status: true,
      slotWindow: true,
      addressLine: true,
      pincode: true,
      collectedMode: true,
    },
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
} as const;

function mapStatusQueryToPrisma(status?: string): any {
  const normalized = String(status || '').trim().toUpperCase();
  if (!normalized || normalized === 'ALL' || normalized === 'ALL_ACTIVE') {
    return undefined;
  }
  if (normalized === 'READY_FOR_PICKUP' || normalized === 'READY_ON_RACK') {
    return 'READY';
  }
  return normalized;
}

@Controller(['orders', 'api/v1/orders'])
export class OrdersController {
  constructor(
    private readonly prisma: PrismaService,
    @Optional() private readonly whatsAppWorker?: WhatsAppWorker,
    @Optional() @Inject(EVENT_BUS) private readonly eventBus?: any,
    @Optional() private readonly r2Storage?: R2StorageService,
    @Optional() private readonly customerHistoryService?: CustomerHistoryService,
  ) {}

  private async assertActiveSubscription(tenant: any): Promise<void> {
    if (!tenant) throw new NotFoundException('Store not found.');

    const nowMs = Date.now();
    const tier = String(tenant.planTier || 'TRIAL').toUpperCase();
    const subStatus = String(
      tenant.subscriptionStatus || (tier === 'TRIAL' ? 'TRIALING' : 'ACTIVE'),
    ).toUpperCase();

    let expired = subStatus === 'EXPIRED' || subStatus === 'SUSPENDED';

    if (!expired && (tier === 'TRIAL' || subStatus === 'TRIALING') && tenant.trialEndsAt) {
      const trialEndMs = new Date(tenant.trialEndsAt).getTime();
      if (!Number.isNaN(trialEndMs) && nowMs > trialEndMs) {
        expired = true;
      }
    }

    if (!expired && subStatus === 'ACTIVE' && tenant.currentPeriodEnd) {
      const periodEndMs = new Date(tenant.currentPeriodEnd).getTime();
      if (!Number.isNaN(periodEndMs) && nowMs > periodEndMs) {
        expired = true;
      }
    }

    if (expired) {
      if (subStatus !== 'EXPIRED' && subStatus !== 'SUSPENDED') {
        await this.prisma.tenant
          .update({
            where: { id: tenant.id },
            data: { subscriptionStatus: 'EXPIRED' } as any,
          })
          .catch(() => null);
      }
      throw new HttpException(
        {
          statusCode: HttpStatus.PAYMENT_REQUIRED,
          code: 'SUBSCRIPTION_EXPIRED',
          message:
            'Your store trial or subscription has expired. Please subscribe to a VastraDesk plan to continue.',
        },
        HttpStatus.PAYMENT_REQUIRED,
      );
    }
  }

  private async dispatchOrderWhatsApp(
    tenantId: string,
    orderId: string,
    event: OrderWaEvent,
    prefetchedOrOptions?: {
      tenant?: any;
      order?: any;
      prefetched?: { tenant?: any; order?: any };
      allowDuplicate?: boolean;
    },
  ): Promise<void> {
    if (this.whatsAppWorker) {
      await this.whatsAppWorker.sendOrderNotification(tenantId, orderId, event, prefetchedOrOptions);
      return;
    }
    if (this.eventBus && typeof this.eventBus.publish === 'function') {
      await this.eventBus.publish(event, { tenantId, orderId });
    }
  }

  @Get()
  async listOrders(
    @Req() req: any,
    @Headers('authorization') authHeader?: string,
    @Query('q') q?: string,
    @Query('status') status?: string,
    @Query('orderType') orderType?: string,
    @Query('period') period?: string,
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('limit') limit?: string,
    @Query('offset') offset?: string,
  ) {
    const claims = verifyRequestSession(req, authHeader);
    if (String(claims?.staffType || '').toUpperCase() === 'DELIVERY_PARTNER') {
      throw new ForbiddenException(
        'Delivery partner accounts can only access the Delivery Run Sheet.',
      );
    }
    const tenantId = claims?.tenantId;
    if (!tenantId) {
      throw new BadRequestException('Missing tenant context in session.');
    }

    const search = (q || '').trim();
    const take = Math.min(200, Math.max(1, Number(limit) || 50));
    const skip = Math.max(0, Number(offset) || 0);

    const now = new Date();
    let createdAtFilter: { gte?: Date; lte?: Date } | undefined;

    const normalizedPeriod = String(period || 'ALL').toUpperCase();
    if (normalizedPeriod === 'WEEKLY') {
      createdAtFilter = { gte: new Date(now.getTime() - 7 * 86400000) };
    } else if (normalizedPeriod === 'MONTHLY') {
      createdAtFilter = { gte: new Date(now.getFullYear(), now.getMonth(), 1) };
    } else if (normalizedPeriod === 'YEARLY') {
      createdAtFilter = { gte: new Date(now.getFullYear(), 0, 1) };
    } else if (normalizedPeriod === 'CUSTOM' && (from || to)) {
      createdAtFilter = {
        ...(from ? { gte: new Date(`${from}T00:00:00.000`) } : {}),
        ...(to ? { lte: new Date(`${to}T23:59:59.999`) } : {}),
      };
    }

    const normalizedOrderType = String(orderType || 'ALL').trim().toUpperCase();
    const andConditions: any[] = [];
    if (search) {
      andConditions.push({
        OR: [
          { orderNumber: { contains: search, mode: 'insensitive' } },
          { rackLocation: { contains: search, mode: 'insensitive' } },
          { customer: { name: { contains: search, mode: 'insensitive' } } },
          { customer: { phone: { contains: search } } },
        ],
      });
    }
    if (normalizedOrderType === 'PICKUP') {
      andConditions.push({
        OR: [
          { orderNumber: { startsWith: 'PK-', mode: 'insensitive' } },
          { deliveryTasks: { some: {} } },
        ],
      });
    } else if (normalizedOrderType === 'WALKIN') {
      andConditions.push({
        NOT: { orderNumber: { startsWith: 'PK-', mode: 'insensitive' } },
        deliveryTasks: { none: {} },
      });
    }

    const baseWhere: any = {
      tenantId,
      ...(createdAtFilter ? { createdAt: createdAtFilter } : {}),
      ...(andConditions.length > 0 ? { AND: andConditions } : {}),
    };

    const prismaStatus = mapStatusQueryToPrisma(status);
    const cacheKey = `orders:list:${tenantId}:${normalizedPeriod}|${from || ''}|${to || ''}|${status || ''}|${normalizedOrderType}|${search}|${take}|${skip}`;

    return runtimeCache.getOrLoad(cacheKey, 15_000, async () => {
      const [rows, grouped] = await Promise.all([
        this.prisma.order.findMany({
          where: {
            ...baseWhere,
            ...(prismaStatus ? { status: prismaStatus } : {}),
            ...(status === 'ALL_ACTIVE'
              ? { status: { notIn: ['DELIVERED', 'CANCELLED'] } as any }
              : {}),
          },
          select: ORDER_LIST_SELECT,
          orderBy: { createdAt: 'desc' },
          take: take + 1,
          skip,
        }),
        this.prisma.order.groupBy({
          by: ['status'],
          where: baseWhere,
          _count: { _all: true },
        }),
      ]);

      let allActiveCount = 0;
      let inProcessCount = 0;
      let readyCount = 0;
      let deliveredCount = 0;
      let cancelledCount = 0;

      for (const g of grouped) {
        const st = String(g.status || '').toUpperCase();
        const cnt = Number(g._count?._all || 0);
        if (st === 'DELIVERED') {
          deliveredCount += cnt;
        } else if (st === 'CANCELLED') {
          cancelledCount += cnt;
        } else {
          allActiveCount += cnt;
          if (st === 'READY') {
            readyCount += cnt;
          } else {
            inProcessCount += cnt;
          }
        }
      }

      const hasMore = rows.length > take;
      const items = (hasMore ? rows.slice(0, take) : rows).map(attachTotalWeightKg);

      return {
        items,
        hasMore,
        nextOffset: skip + items.length,
        counts: {
          ALL_ACTIVE: allActiveCount,
          IN_PROCESS: inProcessCount,
          READY_FOR_PICKUP: readyCount,
          DELIVERED: deliveredCount,
          CANCELLED: cancelledCount,
        },
      };
    });
  }

  @Get('customers/search')
  async searchCustomers(
    @Req() req: any,
    @Headers('authorization') authHeader?: string,
    @Query('q') q?: string,
  ) {
    const claims = verifyRequestSession(req, authHeader);
    if (String(claims?.staffType || '').toUpperCase() === 'DELIVERY_PARTNER') {
      throw new ForbiddenException(
        'Delivery partner accounts can only access the Delivery Run Sheet.',
      );
    }
    const tenantId = claims?.tenantId;
    if (!tenantId) {
      throw new BadRequestException('Missing tenant context in session.');
    }

    const query = (q || '').trim();
    if (!query) return [];

    const normalized = normalizeIndianMobile(query);

    return this.prisma.customer.findMany({
      where: {
        tenantId,
        OR: [
          { phone: { contains: query } },
          ...(normalized ? [{ phone: { contains: normalized } }] : []),
          { name: { contains: query, mode: 'insensitive' } },
        ],
      },
      select: {
        id: true,
        name: true,
        phone: true,
      },
      orderBy: { createdAt: 'desc' },
      take: 10,
    });
  }

  @Get('customers/lookup')
  async lookupCustomer(
    @Req() req: any,
    @Headers('authorization') authHeader?: string,
    @Query('phone') phone?: string,
  ) {
    const claims = verifyRequestSession(req, authHeader);
    if (String(claims?.staffType || '').toUpperCase() === 'DELIVERY_PARTNER') {
      throw new ForbiddenException(
        'Delivery partner accounts can only access the Delivery Run Sheet.',
      );
    }
    const tenantId = claims?.tenantId;
    if (!tenantId) {
      throw new BadRequestException('Missing tenant context in session.');
    }
    if (!this.customerHistoryService) {
      return { found: false, customer: null, stats: null, recentOrders: [] };
    }
    return this.customerHistoryService.lookupCustomerByPhone(tenantId, phone || '');
  }

  @Get('customers/:customerId/orders')
  async getCustomerOrderHistory(
    @Req() req: any,
    @Headers('authorization') authHeader: string | undefined,
    @Param('customerId') customerId: string,
    @Query('status') status?: string,
    @Query('limit') limit?: string,
    @Query('cursor') cursor?: string,
  ) {
    const claims = verifyRequestSession(req, authHeader);
    if (String(claims?.staffType || '').toUpperCase() === 'DELIVERY_PARTNER') {
      throw new ForbiddenException(
        'Delivery partner accounts can only access the Delivery Run Sheet.',
      );
    }
    const tenantId = claims?.tenantId;
    if (!tenantId) {
      throw new BadRequestException('Missing tenant context in session.');
    }
    if (!this.customerHistoryService) {
      return { customer: null, items: [], hasMore: false, nextCursor: null };
    }
    return this.customerHistoryService.getCustomerOrders(tenantId, customerId, {
      status,
      limit: limit ? Number(limit) : 20,
      cursor,
    });
  }

  @Get('delivery-slots')
  async getDeliverySlots(
    @Req() req: any,
    @Headers('authorization') authHeader?: string,
    @Query('from') fromParam?: string,
    @Query('days') daysParam?: string,
  ) {
    const claims = verifyRequestSession(req, authHeader);
    if (String(claims?.staffType || '').toUpperCase() === 'DELIVERY_PARTNER') {
      throw new ForbiddenException(
        'Delivery partner accounts can only access the Delivery Run Sheet.',
      );
    }
    const tenantId = claims?.tenantId;
    if (!tenantId) {
      throw new BadRequestException('Missing tenant context in session.');
    }

    const totalDays = Math.min(31, Math.max(1, Number(daysParam) || 14));
    const todayKey = toIstDateKey(new Date());
    const startKey =
      fromParam && /^\d{4}-\d{2}-\d{2}$/.test(fromParam.trim())
        ? fromParam.trim()
        : todayKey;
    const endKey = addDaysToDateKey(startKey, totalDays - 1);

    return runtimeCache.getOrLoad(
      `orders:slots:${tenantId}:${startKey}:${totalDays}`,
      15_000,
      async () => {
        const { start } = getIstDayBounds(startKey);
        const { end } = getIstDayBounds(endKey);

        const [tenant, existingOrders] = await Promise.all([
          this.prisma.tenant.findUnique({
            where: { id: tenantId },
            select: { id: true, dailyDeliverySlotLimit: true, dailyExpressSlotLimit: true } as any,
          }),
          this.prisma.order.findMany({
            where: {
              tenantId,
              status: { not: 'CANCELLED' } as any,
              expectedDeliveryAt: {
                gte: start,
                lte: end,
              },
            },
            select: {
              expectedDeliveryAt: true,
              expressDelivery: true,
              expressFee: true,
            } as any,
          }),
        ]);

        const totalLimit = Math.max(0, Number((tenant as any)?.dailyDeliverySlotLimit || 0));
        const expressLimit = Math.max(0, Number((tenant as any)?.dailyExpressSlotLimit || 0));

        const countsByDate = new Map<string, { total: number; express: number }>();
        for (const ord of existingOrders as any[]) {
          const key = toIstDateKey(ord.expectedDeliveryAt);
          const curr = countsByDate.get(key) || { total: 0, express: 0 };
          curr.total += 1;
          if (Boolean(ord.expressDelivery) || Number(ord.expressFee || 0) > 0) {
            curr.express += 1;
          }
          countsByDate.set(key, curr);
        }

        const slots = [];
        for (let i = 0; i < totalDays; i++) {
          const dateKey = addDaysToDateKey(startKey, i);
          const bucket = countsByDate.get(dateKey) || { total: 0, express: 0 };
          const totalRemaining = totalLimit > 0 ? Math.max(0, totalLimit - bucket.total) : null;
          const expressRemaining =
            expressLimit > 0 ? Math.max(0, expressLimit - bucket.express) : null;
          const isFull = totalLimit > 0 && bucket.total >= totalLimit;
          const isExpressFull =
            isFull || (expressLimit > 0 && bucket.express >= expressLimit);

          slots.push({
            date: dateKey,
            totalBooked: bucket.total,
            expressBooked: bucket.express,
            totalLimit,
            expressLimit,
            totalRemaining,
            expressRemaining,
            isFull,
            isExpressFull,
          });
        }

        return {
          totalLimit,
          expressLimit,
          slots,
        };
      },
    );
  }

  @Post('upload-photo')
  async uploadPhoto(
    @Req() req: any,
    @Headers('authorization') authHeader: string | undefined,
    @Body() body: { dataUrl?: string; fileName?: string },
  ) {
    const claims = verifyRequestSession(req, authHeader);
    if (String(claims?.staffType || '').toUpperCase() === 'DELIVERY_PARTNER') {
      throw new ForbiddenException(
        'Delivery partner accounts can only access the Delivery Run Sheet.',
      );
    }
    const tenantId = claims?.tenantId;
    if (!tenantId) {
      throw new BadRequestException('Missing tenant context in session.');
    }

    const raw = String(body?.dataUrl || '').trim();
    const match = raw.match(
      /^data:(image\/(?:jpeg|jpg|png|webp));base64,([A-Za-z0-9+/=\r\n]+)$/i,
    );
    if (!match) {
      throw new BadRequestException(
        'Please upload a valid JPEG, PNG, or WebP image.',
      );
    }

    const mimeType =
      match[1].toLowerCase() === 'image/jpg' ? 'image/jpeg' : match[1].toLowerCase();
    const buffer = Buffer.from(match[2].replace(/\s+/g, ''), 'base64');
    if (buffer.length === 0 || buffer.length > 2 * 1024 * 1024) {
      throw new BadRequestException('Image must be smaller than 2 MB.');
    }

    if (this.r2Storage) {
      const presign = await this.r2Storage
        .createPresignedUpload(tenantId, mimeType)
        .catch(() => null);
      if (presign?.configured && presign.uploadUrl && presign.publicUrl) {
        const putRes = await fetch(presign.uploadUrl, {
          method: 'PUT',
          headers: { 'Content-Type': mimeType },
          body: buffer,
        });
        if (putRes.ok) {
          return { url: presign.publicUrl, storage: 'r2' };
        }
      }
    }

    const asset = await (this.prisma as any).mediaAsset.create({
      data: {
        tenantId,
        mimeType,
        fileName: (body?.fileName || 'garment-proof.jpg').slice(0, 120),
        data: buffer,
      },
      select: { id: true },
    });

    const configuredApiBase = (process.env.API_PUBLIC_URL || '').trim().replace(/\/$/, '');
    const hostHeader =
      req?.headers?.['x-forwarded-host'] ||
      req?.headers?.host ||
      `localhost:${process.env.PORT || 4000}`;
    const protoHeader = req?.headers?.['x-forwarded-proto'] || req?.protocol || 'http';
    const baseUrl = configuredApiBase || `${protoHeader}://${hostHeader}`;

    return {
      id: asset.id,
      url: `${baseUrl}/api/v1/public/media/${asset.id}`,
      storage: 'db',
    };
  }

  @Get(':id')
  async getOrder(
    @Req() req: any,
    @Headers('authorization') authHeader: string | undefined,
    @Param('id') id: string,
  ) {
    const claims = verifyRequestSession(req, authHeader);
    if (String(claims?.staffType || '').toUpperCase() === 'DELIVERY_PARTNER') {
      throw new ForbiddenException(
        'Delivery partner accounts can only access the Delivery Run Sheet.',
      );
    }
    const tenantId = claims?.tenantId;
    if (!tenantId) {
      throw new BadRequestException('Missing tenant context in session.');
    }

    const order = await this.prisma.order.findFirst({
      where: { id, tenantId },
      select: ORDER_LIST_SELECT,
    });
    if (!order) throw new NotFoundException('Order not found.');
    return attachTotalWeightKg(order);
  }

  @Post()
  async createOrder(
    @Req() req: any,
    @Headers('authorization') authHeader: string | undefined,
    @Body()
    body: {
      customerPhone?: string;
      customerName?: string;
      expectedDeliveryAt?: string;
      advancePaid?: number;
      advanceMode?: string;
      expressDelivery?: boolean;
      expressFee?: number;
      garmentPhotos?: Array<{ url: string; note?: string }>;
      items?: Array<{
        serviceId: string;
        pricingUnit?: 'PIECE' | 'KG';
        quantity: number;
        weightKg?: number;
        unitPrice?: number;
        itemNotes?: string;
        damagePhotoUrl?: string;
      }>;
    },
  ) {
    const claims = verifyRequestSession(req, authHeader);
    if (String(claims?.staffType || '').toUpperCase() === 'DELIVERY_PARTNER') {
      throw new ForbiddenException(
        'Delivery partner accounts can only access the Delivery Run Sheet.',
      );
    }
    const tenantId = claims?.tenantId;
    if (!tenantId) {
      throw new BadRequestException('Missing tenant context in session.');
    }

    const phone = normalizeIndianMobile(body.customerPhone || '');
    const customerName = (body.customerName || '').trim();
    const rawItems = Array.isArray(body.items) ? body.items : [];

    if (phone.length < 10) {
      throw new BadRequestException('Please enter a valid 10-digit customer mobile number.');
    }
    if (!customerName) {
      throw new BadRequestException('Customer name is required.');
    }
    if (rawItems.length === 0) {
      throw new BadRequestException('Select at least one garment item.');
    }

    const requestedIds = Array.from(
      new Set(rawItems.map((i) => i.serviceId).filter(Boolean)),
    );

    const [tenant, legacyServices, storeRates, existingOrderCount, existingCustomer] =
      await Promise.all([
        this.prisma.tenant.findUnique({ where: { id: tenantId } }),
        this.prisma.service.findMany({
          where: { tenantId },
        }),
        this.prisma.storeServiceRate.findMany({
          where: {
            tenantId,
            id: { in: requestedIds },
          },
          select: {
            id: true,
            basePrice: true,
            pricingUnit: true,
            minWeightKg: true,
            category: { select: { name: true } },
            garmentType: { select: { name: true } },
            service: { select: { name: true } },
          } as any,
        }),
        this.prisma.order.count({ where: { tenantId } }),
        this.prisma.customer.findFirst({
          where: { tenantId, phone },
        }),
      ]);

    await this.assertActiveSubscription(tenant);

    const planTier = String((tenant as any)?.planTier || 'TRIAL').toUpperCase();
    const allowConditionPhotos = planTier !== 'STARTER';

    const orderNumber = `${tenant!.storeCode}-${String(existingOrderCount + 1).padStart(4, '0')}`;
    const legacyServiceMap = new Map(legacyServices.map((s) => [s.id, s]));
    const legacyByNameKey = new Map(
      legacyServices.map((s) => [
        `${String(s.itemName || '').trim().toLowerCase()}::${String(s.serviceType || '').trim().toLowerCase()}`,
        s,
      ]),
    );
    const storeRateMap = new Map((storeRates as any[]).map((r) => [r.id, r]));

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
    let hasExpressItem = false;

    for (let idx = 0; idx < rawItems.length; idx++) {
      const item = rawItems[idx];
      let svc = legacyServiceMap.get(item.serviceId);
      const rateRow = !svc ? storeRateMap.get(item.serviceId) : undefined;

      if (!svc && rateRow) {
        const garmentName = rateRow.garmentType?.name || 'Garment';
        const serviceName = rateRow.service?.name || 'Dry Clean';
        const categoryName = rateRow.category?.name || 'General';
        const ratePrice = Number(rateRow.basePrice ?? 0);
        const ratePricingUnit = normalizePricingUnit(rateRow.pricingUnit);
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
              pricingUnit: ratePricingUnit,
              minWeightKg: rateMinWeight,
              basePrice: ratePrice,
              isActive: true,
            } as any,
          }));
        legacyServiceMap.set(rateRow.id, svc);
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
          throw new BadRequestException('Weight must be greater than 0 kg for KG items.');
        }

        const minWeightRaw =
          rateRow?.minWeightKg !== undefined && rateRow?.minWeightKg !== null
            ? Number(rateRow.minWeightKg)
            : (svc as any).minWeightKg !== undefined && (svc as any).minWeightKg !== null
              ? Number((svc as any).minWeightKg)
              : 0;
        const minWeightKg = Number.isFinite(minWeightRaw) && minWeightRaw > 0 ? minWeightRaw : 0;
        const billableWeightKg = Math.max(rawWeight, minWeightKg);

        lineWeightKg = roundWeightKg(rawWeight);
        lineSubtotal = unitPrice * billableWeightKg;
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
        tagCode: `${orderNumber}-${idx + 1}`,
        ...(item.itemNotes ? { itemNotes: item.itemNotes } : {}),
        ...(allowConditionPhotos && item.damagePhotoUrl
          ? { damagePhotoUrl: item.damagePhotoUrl }
          : {}),
      });
    }

    itemsSubtotal = roundMoney(itemsSubtotal);

    const isExpress = Boolean(body.expressDelivery) || hasExpressItem;
    const totalPieces = orderItemsData.reduce((sum, item) => sum + item.quantity, 0);
    const expressSlabs = totalPieces > 0 ? Math.ceil(totalPieces / 10) : 0;
    const configuredExpressFee = Math.max(0, Number((tenant as any).expressFee ?? 40));
    const expressFee = isExpress ? configuredExpressFee * expressSlabs : 0;

    const preTaxAmount = itemsSubtotal + expressFee;
    const gstEnabled = Boolean((tenant as any).gstEnabled);
    const gstRate = Math.min(28, Math.max(0, Number((tenant as any).gstRate ?? 18)));
    const gstInclusive = Boolean((tenant as any).gstInclusive);

    let gstAmount = 0;
    let totalAmount = preTaxAmount;

    if (gstEnabled && gstRate > 0 && preTaxAmount > 0) {
      if (gstInclusive) {
        gstAmount = Number((preTaxAmount - preTaxAmount / (1 + gstRate / 100)).toFixed(2));
        totalAmount = Number(preTaxAmount.toFixed(2));
      } else {
        gstAmount = Number(((preTaxAmount * gstRate) / 100).toFixed(2));
        totalAmount = Number((preTaxAmount + gstAmount).toFixed(2));
      }
    }

    const sanitizedPhotos =
      allowConditionPhotos && Array.isArray(body.garmentPhotos)
        ? body.garmentPhotos
            .filter((p) => p && typeof p.url === 'string' && p.url.trim().length > 0)
            .slice(0, 8)
            .map((p) => ({
              url: p.url.trim(),
              note: (p.note || '').trim() || undefined,
              uploadedAt: new Date().toISOString(),
            }))
        : [];

    let customer = existingCustomer;
    if (customer) {
      if (customer.name !== customerName) {
        customer = await this.prisma.customer.update({
          where: { id: customer.id },
          data: { name: customerName },
        });
      }
    } else {
      customer = await this.prisma.customer.create({
        data: {
          tenantId,
          name: customerName,
          phone,
        },
      });
    }

    const paidAmount = Math.min(totalAmount, Math.max(0, Number(body.advancePaid || 0)));
    const paymentStatus =
      paidAmount >= totalAmount ? 'PAID' : paidAmount > 0 ? 'PARTIAL' : 'UNPAID';

    const expectedDelivery = body.expectedDeliveryAt
      ? new Date(body.expectedDeliveryAt)
      : new Date(Date.now() + (isExpress ? 0 : 2) * 86400000);

    const deliveryDateKey = toIstDateKey(expectedDelivery);
    const { start: dayStart, end: dayEnd } = getIstDayBounds(deliveryDateKey);
    const totalLimit = Math.max(0, Number((tenant as any).dailyDeliverySlotLimit || 0));
    const expressLimit = Math.max(0, Number((tenant as any).dailyExpressSlotLimit || 0));

    if (totalLimit > 0 || (isExpress && expressLimit > 0)) {
      const sameDateOrders = await this.prisma.order.findMany({
        where: {
          tenantId,
          status: { not: 'CANCELLED' } as any,
          expectedDeliveryAt: {
            gte: dayStart,
            lte: dayEnd,
          },
        },
        select: {
          expressDelivery: true,
          expressFee: true,
        } as any,
      });

      if (totalLimit > 0 && sameDateOrders.length >= totalLimit) {
        throw new BadRequestException(
          `All delivery slots for ${deliveryDateKey} (${totalLimit}/${totalLimit}) are full. Please choose another date.`,
        );
      }

      if (isExpress && expressLimit > 0) {
        const expressCount = (sameDateOrders as any[]).filter(
          (o) => Boolean(o.expressDelivery) || Number(o.expressFee || 0) > 0,
        ).length;
        if (expressCount >= expressLimit) {
          throw new BadRequestException(
            `Express slots for ${deliveryDateKey} (${expressLimit}/${expressLimit}) are full. Please choose another date or disable Express Priority.`,
          );
        }
      }
    }

    if (isExpress && existingCustomer) {
      const existingUserExpress = await this.prisma.order.findFirst({
        where: {
          tenantId,
          customerId: existingCustomer.id,
          status: { not: 'CANCELLED' } as any,
          expectedDeliveryAt: { gte: dayStart, lte: dayEnd },
          OR: [{ expressDelivery: true }, { expressFee: { gt: 0 } }],
        } as any,
        select: { id: true, orderNumber: true },
      });
      if (existingUserExpress) {
        throw new BadRequestException(
          `Express Priority limit: Mobile ${phone} already has Express order ${existingUserExpress.orderNumber} for ${deliveryDateKey}. Only 1 Express order per registered mobile number per day is allowed.`,
        );
      }
    }

    const created = await this.prisma.order.create({
      data: {
        tenantId,
        customerId: customer.id,
        orderNumber,
        publicToken: randomUUID(),
        status: 'RECEIVED',
        expressDelivery: isExpress,
        expressFee,
        gstAmount,
        totalAmount,
        paidAmount,
        paymentStatus,
        paymentMode: paidAmount > 0 ? (body.advanceMode || 'CASH').toUpperCase() : null,
        expectedDeliveryAt: expectedDelivery,
        ...(sanitizedPhotos.length > 0 ? { garmentPhotos: sanitizedPhotos } : {}),
        items: {
          create: orderItemsData,
        },
      } as any,
      select: ORDER_LIST_SELECT,
    });

    const result = attachTotalWeightKg(created);
    runtimeCache.invalidateOrders(tenantId);
    this.dispatchOrderWhatsApp(tenantId, created.id, 'ORDER_CREATED', { tenant, order: result }).catch(
      () => {},
    );

    return result;
  }

  @Patch(':id/rack')
  async assignOrderRack(
    @Req() req: any,
    @Headers('authorization') authHeader: string | undefined,
    @Param('id') id: string,
    @Body() body: { rackLocation?: string },
  ) {
    const claims = verifyRequestSession(req, authHeader);
    if (String(claims?.staffType || '').toUpperCase() === 'DELIVERY_PARTNER') {
      throw new ForbiddenException(
        'Delivery partner accounts can only access the Delivery Run Sheet.',
      );
    }
    const tenantId = claims?.tenantId;
    if (!tenantId) {
      throw new BadRequestException('Missing tenant context in session.');
    }

    const existing = await this.prisma.order.findFirst({
      where: { id, tenantId },
      select: { id: true, rackLocation: true },
    });
    if (!existing) throw new NotFoundException('Order not found.');

    const rackLocation = (body?.rackLocation || '').trim() || null;

    const updated = await this.prisma.order.update({
      where: { id: existing.id },
      data: { rackLocation } as any,
      select: ORDER_LIST_SELECT,
    });
    runtimeCache.invalidateOrders(tenantId);
    return attachTotalWeightKg(updated);
  }

  @Patch(':id/ready')
  async markOrderReady(
    @Req() req: any,
    @Headers('authorization') authHeader: string | undefined,
    @Param('id') id: string,
    @Body() body: { rackLocation?: string },
  ) {
    const claims = verifyRequestSession(req, authHeader);
    if (String(claims?.staffType || '').toUpperCase() === 'DELIVERY_PARTNER') {
      throw new ForbiddenException(
        'Delivery partner accounts can only access the Delivery Run Sheet.',
      );
    }
    const tenantId = claims?.tenantId;
    if (!tenantId) {
      throw new BadRequestException('Missing tenant context in session.');
    }

    const tenant = await this.prisma.tenant.findUnique({ where: { id: tenantId } });
    await this.assertActiveSubscription(tenant);

    const existing = await this.prisma.order.findFirst({
      where: { id, tenantId },
      select: {
        id: true,
        rackLocation: true,
        orderNumber: true,
        totalAmount: true,
        customer: { select: { address: true } },
        items: { select: { id: true } },
        pickupInquiry: { select: { id: true, addressLine: true, pincode: true } },
        deliveryTasks: {
          orderBy: { createdAt: 'asc' },
          select: {
            id: true,
            type: true,
            status: true,
            addressLine: true,
            pincode: true,
            slotWindow: true,
          },
        },
      },
    });
    if (!existing) throw new NotFoundException('Order not found.');

    const pickupTask = existing.deliveryTasks.find((t) => t.type === 'PICKUP');
    const isDoorstepPickupOrder = Boolean(
      existing.pickupInquiry ||
        pickupTask ||
        String(existing.orderNumber || '').toUpperCase().startsWith('PK-'),
    );

    if (isDoorstepPickupOrder) {
      if (pickupTask && pickupTask.status !== 'COMPLETED') {
        throw new BadRequestException(
          'Rider must complete doorstep bag pickup before marking this order Ready for Drop.',
        );
      }
      if (!existing.items.length || Number(existing.totalAmount || 0) <= 0) {
        throw new BadRequestException(
          'Please add collected garments and estimate the bill before marking this order Ready for Drop.',
        );
      }
    }

    const rackLocation =
      body.rackLocation !== undefined
        ? body.rackLocation.trim() || null
        : (existing as any).rackLocation || null;

    const updated = await this.prisma.$transaction(async (tx) => {
      if (isDoorstepPickupOrder) {
        const activeDrop = existing.deliveryTasks.find(
          (t) => t.type === 'DROP' && t.status !== 'FAILED',
        );
        if (!activeDrop) {
          const dropAddress =
            pickupTask?.addressLine ||
            existing.pickupInquiry?.addressLine ||
            existing.customer?.address ||
            'Customer doorstep';
          const dropPin =
            pickupTask?.pincode || existing.pickupInquiry?.pincode || '000000';
          await tx.deliveryTask.create({
            data: {
              tenantId,
              orderId: existing.id,
              type: 'DROP',
              status: 'PENDING',
              addressLine: dropAddress,
              pincode: dropPin,
              slotDate: new Date(),
              slotWindow: 'EVENING',
            },
          });
        }
      }

      // Query AFTER creating the DROP task so deliveryTasks includes the new DROP stop immediately
      return tx.order.update({
        where: { id: existing.id },
        data: {
          status: 'READY',
          rackLocation,
        } as any,
        select: ORDER_LIST_SELECT,
      });
    });

    const result = attachTotalWeightKg(updated);
    runtimeCache.invalidateOrders(tenantId);
    if (isDoorstepPickupOrder) {
      runtimeCache.invalidatePrefix(`dispatch:${tenantId}:`);
    }
    const waEvent: OrderWaEvent = isDoorstepPickupOrder
      ? 'DROP_READY'
      : 'ORDER_READY';
    this.dispatchOrderWhatsApp(tenantId, updated.id, waEvent, { tenant, order: result }).catch(
      () => {},
    );

    return result;
  }

  @Patch(':id/deliver')
  async deliverOrder(
    @Req() req: any,
    @Headers('authorization') authHeader: string | undefined,
    @Param('id') id: string,
    @Body()
    body: {
      paymentMode?: string;
      amountPaidNow?: number;
      deliverNow?: boolean;
      overrideCounterHandover?: boolean;
    },
  ) {
    const claims = verifyRequestSession(req, authHeader);
    if (String(claims?.staffType || '').toUpperCase() === 'DELIVERY_PARTNER') {
      throw new ForbiddenException(
        'Delivery partner accounts can only access the Delivery Run Sheet.',
      );
    }
    const tenantId = claims?.tenantId;
    if (!tenantId) {
      throw new BadRequestException('Missing tenant context in session.');
    }

    const tenant = await this.prisma.tenant.findUnique({ where: { id: tenantId } });
    await this.assertActiveSubscription(tenant);

    const existing = await this.prisma.order.findFirst({
      where: { id, tenantId },
      select: {
        id: true,
        orderNumber: true,
        totalAmount: true,
        paidAmount: true,
        feedbackToken: true,
        deliveryTasks: { select: { id: true, type: true, status: true } },
      },
    });
    if (!existing) throw new NotFoundException('Order not found.');

    const isDoorstepOrder =
      existing.deliveryTasks.length > 0 ||
      String(existing.orderNumber || '').toUpperCase().startsWith('PK-');
    const pickupTask = existing.deliveryTasks.find((t) => t.type === 'PICKUP');
    const openDropTask = existing.deliveryTasks.find(
      (t) => t.type === 'DROP' && t.status !== 'COMPLETED' && t.status !== 'FAILED',
    );

    if (
      isDoorstepOrder &&
      pickupTask &&
      pickupTask.status !== 'COMPLETED'
    ) {
      throw new BadRequestException(
        'Delivery partner has not collected this laundry bag yet.',
      );
    }

    if (
      isDoorstepOrder &&
      openDropTask &&
      body.deliverNow !== false &&
      !body.overrideCounterHandover
    ) {
      throw new BadRequestException(
        'This doorstep order is in the Delivery Partner Drop Queue. The delivery partner should mark it delivered upon payment at the customer doorstep.',
      );
    }

    const total = Number(existing.totalAmount || 0);
    const alreadyPaid = Number(existing.paidAmount || 0);
    const addAmount = Math.max(0, Number(body.amountPaidNow || 0));
    const nextPaid = Math.min(total, alreadyPaid + addAmount);
    const nextPaymentStatus =
      nextPaid >= total ? 'PAID' : nextPaid > 0 ? 'PARTIAL' : 'UNPAID';
    const shouldDeliver = body.deliverNow !== false;
    const isProActive = hasActiveProSubscription(tenant);
    const nextFeedbackToken =
      shouldDeliver && isProActive && !existing.feedbackToken
        ? randomBytes(24).toString('hex')
        : undefined;

    const updated = await this.prisma.$transaction(async (tx) => {
      if (shouldDeliver && openDropTask) {
        await tx.deliveryTask.update({
          where: { id: openDropTask.id },
          data: {
            status: 'COMPLETED',
            collectedMode: body.paymentMode ? body.paymentMode.toUpperCase() : 'CASH',
            collectedAt: new Date(),
          },
        });
      }
      return tx.order.update({
        where: { id: existing.id },
        data: {
          paidAmount: nextPaid,
          paymentStatus: nextPaymentStatus,
          ...(body.paymentMode ? { paymentMode: body.paymentMode.toUpperCase() } : {}),
          ...(shouldDeliver
            ? {
                status: 'DELIVERED',
                deliveredAt: new Date(),
                ...(nextFeedbackToken ? { feedbackToken: nextFeedbackToken } : {}),
              }
            : {}),
        } as any,
        select: ORDER_LIST_SELECT,
      });
    });

    const result = attachTotalWeightKg(updated);
    runtimeCache.invalidateOrders(tenantId);
    if (isDoorstepOrder) {
      runtimeCache.invalidatePrefix(`dispatch:${tenantId}:`);
    }
    if (shouldDeliver) {
      const deliveredEvent: OrderWaEvent = isDoorstepOrder
        ? 'DROP_COMPLETED'
        : 'ORDER_DELIVERED';
      this.dispatchOrderWhatsApp(tenantId, updated.id, deliveredEvent, {
        tenant,
        order: result,
      }).catch(() => {});
    }
    if (addAmount > 0) {
      this.dispatchOrderWhatsApp(tenantId, updated.id, 'PAYMENT_SUCCESSFUL', {
        tenant,
        order: result,
      }).catch(() => {});
    }

    return result;
  }

  @Patch(':id/cancel')
  async cancelOrder(
    @Req() req: any,
    @Headers('authorization') authHeader: string | undefined,
    @Param('id') id: string,
  ) {
    const claims = verifyRequestSession(req, authHeader);
    if (String(claims?.staffType || '').toUpperCase() === 'DELIVERY_PARTNER') {
      throw new ForbiddenException(
        'Delivery partner accounts can only access the Delivery Run Sheet.',
      );
    }
    const tenantId = claims?.tenantId;
    if (!tenantId) {
      throw new BadRequestException('Missing tenant context in session.');
    }

    const tenant = await this.prisma.tenant.findUnique({ where: { id: tenantId } });
    await this.assertActiveSubscription(tenant);

    const existing = await this.prisma.order.findFirst({
      where: { id, tenantId },
      select: { id: true, rackLocation: true },
    });
    if (!existing) throw new NotFoundException('Order not found.');

    const cancelled = await this.prisma.order.update({
      where: { id: existing.id },
      data: { status: 'CANCELLED' } as any,
      select: { id: true, status: true },
    });
    runtimeCache.invalidateOrders(tenantId);
    return cancelled;
  }

  @Post(':id/resend-whatsapp')
  async resendWhatsApp(
    @Req() req: any,
    @Headers('authorization') authHeader: string | undefined,
    @Param('id') id: string,
  ) {
    const claims = verifyRequestSession(req, authHeader);
    if (String(claims?.staffType || '').toUpperCase() === 'DELIVERY_PARTNER') {
      throw new ForbiddenException(
        'Delivery partner accounts can only access the Delivery Run Sheet.',
      );
    }
    const tenantId = claims?.tenantId;
    if (!tenantId) {
      throw new BadRequestException('Missing tenant context in session.');
    }

    const tenant = await this.prisma.tenant.findUnique({ where: { id: tenantId } });
    await this.assertActiveSubscription(tenant);

    const order = await this.prisma.order.findFirst({
      where: { id, tenantId },
      select: {
        id: true,
        status: true,
        orderNumber: true,
        totalAmount: true,
        deliveryTasks: { select: { type: true, status: true } },
      },
    });
    if (!order) throw new NotFoundException('Order not found.');

    const isDoorstep =
      order.deliveryTasks.length > 0 ||
      String(order.orderNumber || '').toUpperCase().startsWith('PK-');
    const pickupTask = order.deliveryTasks.find((t) => t.type === 'PICKUP');
    const dropTask = order.deliveryTasks.find((t) => t.type === 'DROP');

    let event: OrderWaEvent;
    if (isDoorstep) {
      if (order.status === 'DELIVERED') {
        event = 'DROP_COMPLETED';
      } else if (dropTask?.status === 'EN_ROUTE') {
        event = 'DROP_PARTNER_EN_ROUTE';
      } else if (order.status === 'READY') {
        event = 'DROP_READY';
      } else if (Number(order.totalAmount || 0) > 0) {
        event = 'PICKUP_BILL_GENERATED';
      } else if (pickupTask?.status === 'COMPLETED') {
        event = 'PICKUP_COLLECTED';
      } else if (pickupTask?.status === 'EN_ROUTE') {
        event = 'PICKUP_PARTNER_EN_ROUTE';
      } else {
        event = 'PICKUP_REQUEST_ACCEPTED';
      }
    } else {
      event =
        order.status === 'DELIVERED'
          ? 'ORDER_DELIVERED'
          : order.status === 'READY'
            ? 'ORDER_READY'
            : 'ORDER_CREATED';
    }

    await this.dispatchOrderWhatsApp(tenantId, order.id, event, { allowDuplicate: true });

    return {
      queued: true,
      event,
      orderNumber: order.orderNumber,
    };
  }
}