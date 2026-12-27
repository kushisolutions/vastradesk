import {
  Controller,
  Get,
  Post,
  Param,
  Body,
  Res,
  Req,
  Inject,
  Optional,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { randomUUID } from 'crypto';
import { PrismaService } from '../../common/prisma/prisma.service';
import { EVENT_BUS } from '../../common/events/event-bus.interface';
import { WhatsAppWorker, OrderWaEvent } from '../notifications/whatsapp.worker';
import { runtimeCache } from '../../common/cache/runtime-cache';
import {
  buildExactMapsUrl,
  extractClientIp,
  isPrivateOrLocalIp,
  isValidPublicIp,
  parseVisitorUserAgent,
  resolveIpGeoLocation,
} from '../../common/analytics/visitor-parser';

function toIstDateKey(value: Date | string): string {
  const d = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(d.getTime())) {
    return new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
  }
  return d.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
}

function getIstDayBounds(dateKey: string): { start: Date; end: Date } {
  return {
    start: new Date(`${dateKey}T00:00:00.000+05:30`),
    end: new Date(`${dateKey}T23:59:59.999+05:30`),
  };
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

@Controller('api/v1/public')
export class PublicController {
  constructor(
    private readonly prisma: PrismaService,
    @Optional() private readonly whatsAppWorker?: WhatsAppWorker,
    @Optional() @Inject(EVENT_BUS) private readonly eventBus?: any,
  ) {}

  private get siteVisitDelegate(): any {
    return (this.prisma as any).siteVisit ?? null;
  }

  private async dispatchOrderWhatsApp(
    tenantId: string,
    orderId: string,
    event: OrderWaEvent,
    prefetched?: { tenant?: any; order?: any },
  ): Promise<void> {
    if (this.whatsAppWorker) {
      await this.whatsAppWorker.sendOrderNotification(tenantId, orderId, event, prefetched);
      return;
    }
    if (this.eventBus && typeof this.eventBus.publish === 'function') {
      await this.eventBus.publish(event, { tenantId, orderId });
    }
  }

  private async buildDeliverySlots(tenant: any, days = 14) {
    const totalDays = Math.min(31, Math.max(1, days));
    const startKey = toIstDateKey(new Date());
    return runtimeCache.getOrLoad(`orders:slots:${tenant.id}:${startKey}:${totalDays}`, 15_000, async () => {
      const endKey = addDaysToDateKey(startKey, totalDays - 1);
      const { start } = getIstDayBounds(startKey);
      const { end } = getIstDayBounds(endKey);

      const existingOrders = await this.prisma.order.findMany({
        where: {
          tenantId: tenant.id,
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
      });

      const totalLimit = Math.max(0, Number(tenant.dailyDeliverySlotLimit || 0));
      const expressLimit = Math.max(0, Number(tenant.dailyExpressSlotLimit || 0));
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
    });
  }

  @Get('media/:id')
  async getMedia(@Param('id') id: string, @Res() res: any) {
    const asset = await (this.prisma as any).mediaAsset.findUnique({
      where: { id },
    });
    if (!asset) {
      throw new NotFoundException('Photo not found.');
    }

    res.setHeader('Content-Type', asset.mimeType || 'image/jpeg');
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    res.send(Buffer.from(asset.data));
  }

  @Get('stores')
  async listPublicStores() {
    return runtimeCache.getOrLoad('public:stores', 300_000, async () => {
      const tenants = await this.prisma.tenant.findMany({
        where: { status: { not: 'SUSPENDED' } },
        orderBy: { name: 'asc' },
        select: {
          id: true,
          name: true,
          storeCode: true,
          planTier: true,
          phone: true,
          address: true,
          expressFee: true,
          gstEnabled: true,
          gstRate: true,
          gstInclusive: true,
        },
      });

      return tenants.map((t) => ({
        id: t.id,
        name: t.name,
        storeCode: t.storeCode,
        planTier: String((t as any).planTier || 'TRIAL').toUpperCase(),
        phone: t.phone || '',
        address: t.address || '',
        expressFee: Number(t.expressFee ?? 40),
        gstEnabled: Boolean(t.gstEnabled),
        gstRate: Number(t.gstRate ?? 18),
        gstInclusive: Boolean(t.gstInclusive),
      }));
    });
  }

  @Get('stores/:storeCode/catalog')
  async getStorePublicCatalog(@Param('storeCode') storeCode: string) {
    const normalizedCode = storeCode.trim().toLowerCase();
    const cachedStatic = await runtimeCache.getOrLoad(
      `public:catalog:${normalizedCode}`,
      300_000,
      async () => {
        const tenant = await this.prisma.tenant.findFirst({
          where: {
            storeCode: { equals: storeCode.trim(), mode: 'insensitive' },
            status: { not: 'SUSPENDED' },
          },
        });

        if (!tenant) {
          throw new NotFoundException(`Store "${storeCode}" was not found or is inactive.`);
        }

        const garmentSettingDelegate = (this.prisma as any).storeGarmentSetting;

        const [globalCatalog, serviceSettings, garmentSettings, rates] =
          await Promise.all([
            runtimeCache.getOrLoad('catalog:global:all', 300_000, async () => {
              const [categories, garmentTypes, services] = await Promise.all([
                this.prisma.garmentCategory.findMany({
                  where: { isActive: true },
                  select: { id: true, name: true, nameTe: true, slug: true, sortOrder: true, isActive: true } as any,
                  orderBy: { sortOrder: 'asc' },
                }),
                this.prisma.garmentType.findMany({
                  where: { isActive: true },
                  select: {
                    id: true,
                    categoryId: true,
                    name: true,
                    nameTe: true,
                    slug: true,
                    imageUrl: true,
                    isPopular: true,
                    sortOrder: true,
                    defaultTurnaroundDays: true,
                    isActive: true,
                  } as any,
                  orderBy: { sortOrder: 'asc' },
                }),
                this.prisma.garmentService.findMany({
                  select: {
                    id: true,
                    name: true,
                    nameTe: true,
                    slug: true,
                    sortOrder: true,
                    isActive: true,
                  } as any,
                  orderBy: { sortOrder: 'asc' },
                }),
              ]);
              return { categories, garmentTypes, services };
            }),
            this.prisma.storeServiceSetting.findMany({
              where: { tenantId: tenant.id },
            }),
            garmentSettingDelegate
              ? garmentSettingDelegate.findMany({ where: { tenantId: tenant.id } })
              : Promise.resolve([]),
            this.prisma.storeServiceRate.findMany({
              where: { tenantId: tenant.id, isVisibleInPos: true },
              select: {
                id: true,
                garmentTypeId: true,
                serviceId: true,
                basePrice: true,
              },
            }),
          ]);

        const categories = globalCatalog.categories as any[];
        const garmentTypes = globalCatalog.garmentTypes as any[];
        const services = (globalCatalog.services as any[]).filter((s) => s.isActive !== false);

        const svcSettingMap = new Map(serviceSettings.map((s) => [s.serviceId, s.isEnabled]));
        const enabledServices = services
          .filter((s) => svcSettingMap.get(s.id) ?? true)
          .map((s) => ({
            id: s.id,
            name: s.name,
            nameTe: (s as any).nameTe || null,
            slug: s.slug,
            sortOrder: s.sortOrder,
          }));
        const enabledServiceMap = new Map(enabledServices.map((s) => [s.id, s]));

        const garmentSettingMap = new Map<string, any>(
          (garmentSettings as any[]).map((g) => [g.garmentTypeId, g]),
        );
        const categoryMap = new Map(categories.map((c) => [c.id, c]));

        const ratesByGarment = new Map<string, any[]>();
        for (const r of rates as any[]) {
          const svc = enabledServiceMap.get(r.serviceId);
          if (!svc) continue;
          const list = ratesByGarment.get(r.garmentTypeId) || [];
          list.push({
            rateId: r.id,
            serviceId: r.serviceId,
            serviceName: svc.name,
            serviceNameTe: svc.nameTe || null,
            serviceSlug: svc.slug,
            sortOrder: svc.sortOrder ?? 999,
            basePrice: Number(r.basePrice),
          });
          ratesByGarment.set(r.garmentTypeId, list);
        }
        for (const list of ratesByGarment.values()) {
          list.sort((a, b) => (a.sortOrder ?? 999) - (b.sortOrder ?? 999));
        }

        const garments = garmentTypes
          .map((g: any) => {
            const override = garmentSettingMap.get(g.id);
            const isEnabled = override ? Boolean(override.isEnabled) : true;
            if (!isEnabled) return null;
            const cat = categoryMap.get(g.categoryId);
            if (!cat) return null;
            const garmentRates = ratesByGarment.get(g.id) || [];
            if (garmentRates.length === 0) return null;

            return {
              id: g.id,
              categoryId: cat.id,
              categoryName: cat.name,
              categoryNameTe: (cat as any).nameTe || null,
              categorySlug: cat.slug,
              name: g.name,
              nameTe: g.nameTe || null,
              slug: g.slug,
              imageUrl: override?.customImageUrl || g.imageUrl || null,
              isPopular: override ? Boolean(override.isPopular) : Boolean(g.isPopular),
              defaultTurnaroundDays: g.defaultTurnaroundDays,
              rates: garmentRates,
            };
          })
          .filter(Boolean);

        return {
          store: {
            id: tenant.id,
            name: tenant.name,
            storeCode: tenant.storeCode,
            planTier: String((tenant as any).planTier || 'TRIAL').toUpperCase(),
            phone: (tenant as any).phone || '',
            address: (tenant as any).address || '',
            upiId: (tenant as any).upiVpa || '',
            gstEnabled: Boolean((tenant as any).gstEnabled),
            gstRate: Number((tenant as any).gstRate ?? 18),
            gstInclusive: Boolean((tenant as any).gstInclusive),
            expressFee: Number((tenant as any).expressFee ?? 40),
            dailyDeliverySlotLimit: Number((tenant as any).dailyDeliverySlotLimit ?? 0),
            dailyExpressSlotLimit: Number((tenant as any).dailyExpressSlotLimit ?? 0),
          },
          categories: categories.map((c: any) => ({
            id: c.id,
            name: c.name,
            nameTe: c.nameTe || null,
            slug: c.slug,
            sortOrder: c.sortOrder,
          })),
          services: enabledServices,
          garments,
        };
      },
    );

    const deliverySlots = await this.buildDeliverySlots(cachedStatic.store, 14);
    return {
      ...cachedStatic,
      deliverySlots,
    };
  }

  @Post('stores/:storeCode/orders')
  async createPublicOrder(
    @Param('storeCode') storeCode: string,
    @Body()
    body: {
      customerPhone?: string;
      customerName?: string;
      expectedDeliveryAt?: string;
      expressDelivery?: boolean;
      notes?: string;
      items?: Array<{
        rateId: string;
        quantity: number;
        itemNotes?: string;
      }>;
    },
  ) {
    const tenant = await this.prisma.tenant.findFirst({
      where: {
        storeCode: { equals: storeCode.trim(), mode: 'insensitive' },
        status: { not: 'SUSPENDED' },
      },
    });
    if (!tenant) {
      throw new NotFoundException(`Store "${storeCode}" was not found or is inactive.`);
    }

    const phone = normalizeIndianMobile(body.customerPhone || '');
    const customerName = (body.customerName || '').trim();
    const rawItems = Array.isArray(body.items) ? body.items : [];

    if (phone.length < 10) {
      throw new BadRequestException('Please enter a valid 10-digit mobile number.');
    }
    if (!customerName) {
      throw new BadRequestException('Please enter your name.');
    }
    if (rawItems.length === 0) {
      throw new BadRequestException('Please add at least one garment to your order.');
    }

    const rateIds = Array.from(new Set(rawItems.map((i) => i.rateId).filter(Boolean)));
    const [storeRates, existingOrderCount, existingCustomer] = await Promise.all([
      this.prisma.storeServiceRate.findMany({
        where: {
          tenantId: tenant.id,
          id: { in: rateIds },
          isVisibleInPos: true,
        },
        include: {
          category: { select: { name: true } },
          garmentType: { select: { name: true } },
          service: { select: { name: true } },
        },
      }),
      this.prisma.order.count({ where: { tenantId: tenant.id } }),
      this.prisma.customer.findFirst({
        where: { tenantId: tenant.id, phone },
      }),
    ]);

    const rateMap = new Map(storeRates.map((r) => [r.id, r]));
    const orderNumber = `${tenant.storeCode}-${String(existingOrderCount + 1).padStart(4, '0')}`;

    const orderItemsData: Array<{
      tenantId: string;
      serviceId: string;
      quantity: number;
      unitPrice: number;
      tagCode: string;
      itemNotes?: string;
    }> = [];

    let itemsSubtotal = 0;
    let hasExpressItem = false;

    for (let idx = 0; idx < rawItems.length; idx++) {
      const item = rawItems[idx];
      const rateRow = rateMap.get(item.rateId);
      if (!rateRow) {
        throw new BadRequestException('One or more selected garment services are unavailable.');
      }

      const garmentName = rateRow.garmentType?.name || 'Garment';
      const serviceName = rateRow.service?.name || 'Dry Clean';
      const categoryName = rateRow.category?.name || 'General';
      const unitPrice = Math.max(0, Number(rateRow.basePrice ?? 0));

      const svc =
        (await this.prisma.service.findFirst({
          where: {
            tenantId: tenant.id,
            itemName: garmentName,
            serviceType: serviceName,
          },
        })) ||
        (await this.prisma.service.create({
          data: {
            tenantId: tenant.id,
            itemName: garmentName,
            serviceType: serviceName,
            category: categoryName,
            basePrice: unitPrice,
            isActive: true,
          },
        }));

      const qty = Math.max(1, Math.round(Number(item.quantity || 1)));
      if (serviceName.toLowerCase().includes('express')) {
        hasExpressItem = true;
      }

      itemsSubtotal += unitPrice * qty;
      const combinedNote = [item.itemNotes?.trim(), idx === 0 ? body.notes?.trim() : undefined]
        .filter(Boolean)
        .join(' | ');

      orderItemsData.push({
        tenantId: tenant.id,
        serviceId: svc.id,
        quantity: qty,
        unitPrice,
        tagCode: `${orderNumber}-${idx + 1}`,
        ...(combinedNote ? { itemNotes: combinedNote } : {}),
      });
    }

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

    const expectedDelivery = body.expectedDeliveryAt
      ? new Date(body.expectedDeliveryAt)
      : new Date(Date.now() + (isExpress ? 2 : 3) * 86400000);

    const deliveryDateKey = toIstDateKey(expectedDelivery);
    const { start: dayStart, end: dayEnd } = getIstDayBounds(deliveryDateKey);
    const totalLimit = Math.max(0, Number((tenant as any).dailyDeliverySlotLimit || 0));
    const expressLimit = Math.max(0, Number((tenant as any).dailyExpressSlotLimit || 0));

    if (totalLimit > 0 || (isExpress && expressLimit > 0)) {
      const sameDateOrders = await this.prisma.order.findMany({
        where: {
          tenantId: tenant.id,
          status: { not: 'CANCELLED' } as any,
          expectedDeliveryAt: { gte: dayStart, lte: dayEnd },
        },
        select: { expressDelivery: true, expressFee: true } as any,
      });

      if (totalLimit > 0 && sameDateOrders.length >= totalLimit) {
        throw new BadRequestException(
          `All delivery slots for ${deliveryDateKey} are full. Please choose another date.`,
        );
      }

      if (isExpress && expressLimit > 0) {
        const expressCount = (sameDateOrders as any[]).filter(
          (o) => Boolean(o.expressDelivery) || Number(o.expressFee || 0) > 0,
        ).length;
        if (expressCount >= expressLimit) {
          throw new BadRequestException(
            `Express slots for ${deliveryDateKey} are full. Please choose another date.`,
          );
        }
      }
    }

    if (isExpress && existingCustomer) {
      const existingUserExpress = await this.prisma.order.findFirst({
        where: {
          tenantId: tenant.id,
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
          tenantId: tenant.id,
          name: customerName,
          phone,
        },
      });
    }

    const created = await this.prisma.order.create({
      data: {
        tenantId: tenant.id,
        customerId: customer.id,
        orderNumber,
        publicToken: randomUUID(),
        status: 'RECEIVED',
        expressDelivery: isExpress,
        expressFee,
        gstAmount,
        totalAmount,
        paidAmount: 0,
        paymentStatus: totalAmount === 0 ? 'PAID' : 'UNPAID',
        paymentMode: null,
        expectedDeliveryAt: expectedDelivery,
        items: {
          create: orderItemsData,
        },
      } as any,
      select: {
        id: true,
        orderNumber: true,
        publicToken: true,
        totalAmount: true,
        expectedDeliveryAt: true,
      },
    });

    runtimeCache.invalidateOrders(tenant.id);
    this.dispatchOrderWhatsApp(tenant.id, created.id, 'ORDER_CREATED', { tenant }).catch(() => {});

    return created;
  }

  @Get('track/:token')
  async trackOrder(@Param('token') token: string) {
    let cleanToken = String(token || '').trim();
    try {
      cleanToken = decodeURIComponent(cleanToken);
    } catch {
      // Keep original token if already decoded or malformed
    }
    // Meta dynamic URL templates sometimes include literal "{{1}}" before the appended token
    cleanToken = cleanToken.replace(/^(?:\{\{\d+\}\})+/g, '').trim();
    if (!cleanToken) {
      throw new NotFoundException('Order tracking link is invalid.');
    }

    const order = await this.prisma.order.findUnique({
      where: { publicToken: cleanToken },
      include: {
        customer: true,
        tenant: true,
        pickupInquiry: {
          select: {
            id: true,
            preferredDate: true,
            slotWindow: true,
            addressLine: true,
            landmark: true,
            pincode: true,
            notes: true,
            status: true,
          },
        },
        deliveryTasks: {
          orderBy: { createdAt: 'asc' },
          select: {
            id: true,
            type: true,
            status: true,
            addressLine: true,
            pincode: true,
            slotDate: true,
            slotWindow: true,
            collectedMode: true,
            collectedAt: true,
          },
        },
        items: {
          include: {
            service: true,
          },
        },
      },
    });

    if (!order) {
      throw new NotFoundException(
        'Order or receipt not found for this link. If this order was created in a test/UAT environment, open it on that environment.',
      );
    }

    const garmentPhotos = Array.isArray((order as any).garmentPhotos)
      ? (order as any).garmentPhotos
      : [];

    const itemNames = Array.from(
      new Set(
        order.items
          .map((it) => it.service.itemName.replace(/^\[ARCHIVED\]\s*/, '').trim())
          .filter(Boolean),
      ),
    );
    const serviceNames = Array.from(
      new Set(order.items.map((it) => (it.service.serviceType || '').trim()).filter(Boolean)),
    );

    const [garmentMeta, serviceMeta] = await Promise.all([
      itemNames.length > 0
        ? this.prisma.garmentType.findMany({
            where: { name: { in: itemNames } },
            select: { name: true, nameTe: true, imageUrl: true },
          })
        : Promise.resolve([]),
      serviceNames.length > 0
        ? this.prisma.garmentService.findMany({
            where: { name: { in: serviceNames } },
            select: { name: true, nameTe: true },
          })
        : Promise.resolve([]),
    ]);

    const garmentMetaMap = new Map(
      garmentMeta.map((g: any) => [g.name.toLowerCase(), g]),
    );
    const serviceMetaMap = new Map(
      serviceMeta.map((s: any) => [s.name.toLowerCase(), s]),
    );

    return {
      order: {
        id: order.id,
        orderNumber: order.orderNumber,
        publicToken: order.publicToken,
        status: order.status,
        rackLocation: order.rackLocation,
        expressDelivery:
          Boolean((order as any).expressDelivery) ||
          Number((order as any).expressFee || 0) > 0,
        expressFee: Number((order as any).expressFee || 0),
        gstAmount: Number((order as any).gstAmount || 0),
        totalAmount: Number(order.totalAmount),
        paidAmount: Number(order.paidAmount),
        paymentStatus: order.paymentStatus,
        paymentMode: order.paymentMode,
        notes: (order as any).notes || null,
        garmentPhotos,
        expectedDeliveryAt: order.expectedDeliveryAt,
        deliveredAt: order.deliveredAt,
        createdAt: order.createdAt,
      },
      customer: {
        name: order.customer.name,
        phone: order.customer.phone,
      },
      tenant: {
        name: order.tenant.name,
        storeCode: order.tenant.storeCode,
        planTier: String((order.tenant as any).planTier || 'TRIAL').toUpperCase(),
        upiId: (order.tenant as any).upiVpa || (order.tenant as any).upiId || '',
        phone: (order.tenant as any).phone || '',
        address: (order.tenant as any).address || '',
        gstEnabled: Boolean((order.tenant as any).gstEnabled),
        gstin: (order.tenant as any).gstin || '',
      },
      pickupInquiry: (order as any).pickupInquiry || null,
      deliveryTasks: Array.isArray((order as any).deliveryTasks)
        ? (order as any).deliveryTasks
        : [],
      items: order.items.map((item) => {
        const cleanName = item.service.itemName.replace(/^\[ARCHIVED\]\s*/, '');
        const gm = garmentMetaMap.get(cleanName.toLowerCase());
        const sm = serviceMetaMap.get((item.service.serviceType || '').toLowerCase());
        const pricingUnit =
          String((item as any).pricingUnit || (item.service as any).pricingUnit || 'PIECE').toUpperCase() === 'KG'
            ? 'KG'
            : 'PIECE';
        const weightKg =
          (item as any).weightKg !== null && (item as any).weightKg !== undefined
            ? Number((item as any).weightKg)
            : null;
        const minW = Number((item.service as any).minWeightKg || 0);
        const unitPrice = Number(item.unitPrice);
        const lineTotal =
          pricingUnit === 'KG' && weightKg && weightKg > 0
            ? Number((unitPrice * (minW > 0 ? Math.max(weightKg, minW) : weightKg)).toFixed(2))
            : Number((unitPrice * item.quantity).toFixed(2));
        return {
          id: item.id,
          pricingUnit,
          quantity: item.quantity,
          weightKg,
          unitPrice,
          lineTotal,
          tagCode: item.tagCode,
          itemNotes: item.itemNotes,
          damagePhotoUrl: item.damagePhotoUrl,
          service: {
            name: cleanName,
            nameTe: gm?.nameTe || null,
            imageUrl: gm?.imageUrl || null,
            itemName: cleanName,
            serviceType: item.service.serviceType,
            serviceTypeTe: sm?.nameTe || null,
            category: item.service.serviceType || item.service.category,
          },
        };
      }),
    };
  }

  @Post('analytics/visit')
  async trackVisitorActivity(@Req() req: any, @Body() rawBody: any) {
    const siteVisit = this.siteVisitDelegate;
    if (!siteVisit) {
      return { ok: true };
    }

    let body = rawBody;
    if (typeof rawBody === 'string') {
      try {
        body = JSON.parse(rawBody);
      } catch {
        body = {};
      }
    }

    const visitKey = String(body?.visitKey || '').trim().slice(0, 120);
    const visitorId = String(body?.visitorId || '').trim().slice(0, 120);
    const sessionId = String(body?.sessionId || '').trim().slice(0, 120);
    if (!visitKey || !visitorId || !sessionId) {
      throw new BadRequestException('visitKey, visitorId, and sessionId are required.');
    }

    const rawPath = String(body?.path || '/').trim() || '/';
    const path = rawPath.slice(0, 300).split('?')[0] || '/';
    const referrer = body?.referrer ? String(body.referrer).trim().slice(0, 400) : null;
    const screenWidth = Number.isFinite(Number(body?.screenWidth))
      ? Math.max(0, Math.min(10000, Math.round(Number(body.screenWidth))))
      : null;
    const screenHeight = Number.isFinite(Number(body?.screenHeight))
      ? Math.max(0, Math.min(10000, Math.round(Number(body.screenHeight))))
      : null;
    const durationSeconds = Number.isFinite(Number(body?.durationSeconds))
      ? Math.max(0, Math.min(86400, Math.round(Number(body.durationSeconds))))
      : 0;
    const maxScrollDepth = Number.isFinite(Number(body?.maxScrollDepth))
      ? Math.max(0, Math.min(100, Math.round(Number(body.maxScrollDepth))))
      : 0;
    const fullScrolled = Boolean(body?.fullScrolled) || maxScrollDepth >= 90;
    const userRole = body?.userRole ? String(body.userRole).trim().toUpperCase().slice(0, 30) : 'GUEST';

    const rawLat = Number(body?.latitude);
    const rawLng = Number(body?.longitude);
    const hasValidGps =
      body?.latitude !== undefined &&
      body?.latitude !== null &&
      body?.longitude !== undefined &&
      body?.longitude !== null &&
      Number.isFinite(rawLat) &&
      Number.isFinite(rawLng) &&
      rawLat >= -90 &&
      rawLat <= 90 &&
      rawLng >= -180 &&
      rawLng <= 180 &&
      !(rawLat === 0 && rawLng === 0);
    const gpsLat = hasValidGps ? rawLat : null;
    const gpsLng = hasValidGps ? rawLng : null;
    const gpsMapsUrl = hasValidGps ? buildExactMapsUrl(rawLat, rawLng) : null;

    const serverIp = extractClientIp(req);
    const bodyPublicIp = isValidPublicIp(String(body?.clientIp || ''));
    const ipAddress =
      serverIp !== 'Unknown' && !isPrivateOrLocalIp(serverIp)
        ? serverIp
        : bodyPublicIp || serverIp;
    const uaHeader = String(req?.headers?.['user-agent'] || '');
    const parsedUa = parseVisitorUserAgent(
      uaHeader,
      screenWidth,
      body?.deviceHint ? String(body.deviceHint) : '',
    );
    const now = new Date();

    const applyMergeUpdate = async (existing: any) => {
      const resolvedIp =
        (existing.ipAddress === 'Unknown' || isPrivateOrLocalIp(existing.ipAddress)) &&
        ipAddress !== 'Unknown' &&
        !isPrivateOrLocalIp(ipAddress)
          ? ipAddress
          : existing.ipAddress;

      let geoPatch: Record<string, any> = {};
      if (gpsLat !== null && gpsLng !== null && gpsMapsUrl) {
        geoPatch = {
          locationUrl: gpsMapsUrl,
          latitude: gpsLat,
          longitude: gpsLng,
        };
        if (!existing.locationLabel && resolvedIp !== 'Unknown' && !isPrivateOrLocalIp(resolvedIp)) {
          const geo = await resolveIpGeoLocation(resolvedIp, req?.headers).catch(() => ({ locationLabel: null }));
          if (geo.locationLabel) geoPatch.locationLabel = geo.locationLabel;
        }
      }

      await siteVisit.update({
        where: { visitKey },
        data: {
          ipAddress: resolvedIp,
          ...geoPatch,
          durationSeconds: Math.max(existing.durationSeconds || 0, durationSeconds),
          maxScrollDepth: Math.max(existing.maxScrollDepth || 0, maxScrollDepth),
          fullScrolled: Boolean(existing.fullScrolled) || fullScrolled,
          userRole: existing.userRole === 'GUEST' && userRole !== 'GUEST' ? userRole : existing.userRole,
          lastSeenAt: now,
        },
      });
    };

    const visitSelect = {
      id: true,
      ipAddress: true,
      locationLabel: true,
      locationUrl: true,
      latitude: true,
      longitude: true,
      durationSeconds: true,
      maxScrollDepth: true,
      fullScrolled: true,
      userRole: true,
    };

    let existing: any = null;
    try {
      existing = await siteVisit.findUnique({
        where: { visitKey },
        select: visitSelect,
      });

      if (existing) {
        await applyMergeUpdate(existing);
      } else {
        let locationLabel: string | null = null;
        if (gpsLat !== null && gpsLng !== null && ipAddress !== 'Unknown' && !isPrivateOrLocalIp(ipAddress)) {
          const geo = await resolveIpGeoLocation(ipAddress, req?.headers).catch(() => ({ locationLabel: null }));
          locationLabel = geo.locationLabel;
        }
        try {
          await siteVisit.create({
            data: {
              visitKey,
              visitorId,
              sessionId,
              path,
              referrer,
              ipAddress,
              locationLabel,
              locationUrl: gpsMapsUrl,
              latitude: gpsLat,
              longitude: gpsLng,
              userAgent: uaHeader ? uaHeader.slice(0, 500) : null,
              deviceType: parsedUa.deviceType,
              deviceModel: parsedUa.deviceModel,
              osName: parsedUa.osName,
              browserName: parsedUa.browserName,
              screenWidth,
              screenHeight,
              durationSeconds,
              maxScrollDepth,
              fullScrolled,
              userRole,
              startedAt: now,
              lastSeenAt: now,
            },
          });
        } catch (err: any) {
          if (err?.code === 'P2002') {
            const raced = await siteVisit.findUnique({
              where: { visitKey },
              select: visitSelect,
            });
            if (raced) {
              await applyMergeUpdate(raced);
            }
          } else {
            throw err;
          }
        }
      }
    } catch {
      return { ok: false };
    }

    return { ok: true };
  }
}