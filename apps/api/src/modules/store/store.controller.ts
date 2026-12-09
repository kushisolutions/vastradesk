import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Body,
  Param,
  Query,
  Req,
  Headers,
  BadRequestException,
  NotFoundException,
  ForbiddenException,
} from '@nestjs/common';
import { PrismaService } from '../../common/prisma/prisma.service';
import { verifyRequestSession } from '../../common/auth/session.util';

type ReportRange = 'weekly' | 'monthly' | 'quarterly' | 'yearly' | 'custom';

@Controller(['store', 'api/v1/store'])
export class StoreController {
  constructor(private readonly prisma: PrismaService) {}

  private mapServiceDto(svc: any) {
    const cleanItemName = (svc.itemName || '').replace(/^\[ARCHIVED\]\s*/, '');
    return {
      ...svc,
      name: cleanItemName,
      itemName: cleanItemName,
      basePrice: Number(svc.basePrice ?? 0),
    };
  }

  private serializeStoreProfile(tenant: any) {
    return {
      id: tenant.id,
      name: tenant.name,
      storeCode: tenant.storeCode,
      upiId: tenant.upiVpa || '',
      upiVpa: tenant.upiVpa || '',
      phone: tenant.phone || '',
      address: tenant.address || '',
      gstEnabled: Boolean(tenant.gstEnabled),
      gstin: tenant.gstin || '',
      gstRate: Number(tenant.gstRate ?? 18),
      gstInclusive: Boolean(tenant.gstInclusive),
      expressFee: Number(tenant.expressFee ?? 40),
    };
  }

  @Get('profile')
  async getStoreProfile(@Req() req: any, @Headers('authorization') authHeader?: string) {
    const claims = verifyRequestSession(req, authHeader);
    const tenant = await this.prisma.tenant.findUnique({ where: { id: claims.tenantId } });
    if (!tenant) throw new NotFoundException('Store not found.');
    return this.serializeStoreProfile(tenant);
  }

  @Patch('profile')
  async updateStoreProfile(
    @Req() req: any,
    @Headers('authorization') authHeader: string | undefined,
    @Body()
    body: {
      name?: string;
      upiId?: string;
      upiVpa?: string;
      phone?: string;
      address?: string;
      gstEnabled?: boolean;
      gstin?: string;
      gstRate?: number;
      gstInclusive?: boolean;
      expressFee?: number;
    },
  ) {
    const claims = verifyRequestSession(req, authHeader);
    if (claims.role !== 'OWNER' && claims.role !== 'SUPER_ADMIN') {
      throw new ForbiddenException('Only Store Owners can update store settings.');
    }

    const patch: any = {};
    if (body.name?.trim()) patch.name = body.name.trim();
    const rawUpi = body.upiId !== undefined ? body.upiId : body.upiVpa;
    if (rawUpi !== undefined) patch.upiVpa = rawUpi.trim() || null;
    if (body.phone?.trim()) patch.phone = body.phone.trim();
    if (body.address !== undefined) patch.address = body.address.trim() || null;

    if (body.gstEnabled !== undefined) patch.gstEnabled = Boolean(body.gstEnabled);
    if (body.gstin !== undefined) patch.gstin = body.gstin.trim().toUpperCase() || null;
    if (body.gstRate !== undefined && !Number.isNaN(Number(body.gstRate))) {
      patch.gstRate = Math.min(28, Math.max(0, Number(body.gstRate)));
    }
    if (body.gstInclusive !== undefined) patch.gstInclusive = Boolean(body.gstInclusive);
    if (body.expressFee !== undefined && !Number.isNaN(Number(body.expressFee))) {
      patch.expressFee = Math.max(0, Number(body.expressFee));
    }

    const updated = await this.prisma.tenant.update({
      where: { id: claims.tenantId },
      data: patch,
    });

    return this.serializeStoreProfile(updated);
  }

  @Get('catalog-hierarchy')
  async getCatalogHierarchy(@Req() req: any, @Headers('authorization') authHeader?: string) {
    const claims = verifyRequestSession(req, authHeader);
    const [categories, garmentTypes, services, storeRates] = await Promise.all([
      this.prisma.garmentCategory.findMany({
        where: { isActive: true },
        orderBy: { sortOrder: 'asc' },
      }),
      this.prisma.garmentType.findMany({
        where: { isActive: true },
        orderBy: { sortOrder: 'asc' },
      }),
      this.prisma.garmentService.findMany({
        where: { isActive: true },
        orderBy: { sortOrder: 'asc' },
      }),
      this.prisma.storeServiceRate.findMany({
        where: { tenantId: claims.tenantId },
        include: {
          category: true,
          garmentType: true,
          service: true,
        },
        orderBy: { createdAt: 'asc' },
      }),
    ]);

    return {
      categories,
      garmentTypes,
      services,
      rates: storeRates.map((r) => ({
        id: r.id,
        tenantId: r.tenantId,
        categoryId: r.categoryId,
        categoryName: r.category?.name || '',
        garmentTypeId: r.garmentTypeId,
        garmentTypeName: r.garmentType?.name || '',
        defaultTurnaroundDays: r.garmentType?.defaultTurnaroundDays ?? 2,
        serviceId: r.serviceId,
        serviceName: r.service?.name || '',
        basePrice: Number(r.basePrice ?? 0),
        isVisibleInPos: Boolean(r.isVisibleInPos),
      })),
    };
  }

  @Get('rates')
  async listStoreRates(
    @Req() req: any,
    @Headers('authorization') authHeader?: string,
    @Query('visibleOnly') visibleOnly?: string,
  ) {
    const claims = verifyRequestSession(req, authHeader);
    const rows = await this.prisma.storeServiceRate.findMany({
      where: {
        tenantId: claims.tenantId,
        ...(visibleOnly === 'true' ? { isVisibleInPos: true } : {}),
      },
      include: {
        category: true,
        garmentType: true,
        service: true,
      },
      orderBy: [
        { category: { sortOrder: 'asc' } },
        { garmentType: { sortOrder: 'asc' } },
        { service: { sortOrder: 'asc' } },
      ],
    });

    return rows.map((r) => ({
      id: r.id,
      tenantId: r.tenantId,
      categoryId: r.categoryId,
      categoryName: r.category?.name || '',
      garmentTypeId: r.garmentTypeId,
      garmentTypeName: r.garmentType?.name || '',
      defaultTurnaroundDays: r.garmentType?.defaultTurnaroundDays ?? 2,
      serviceId: r.serviceId,
      serviceName: r.service?.name || '',
      basePrice: Number(r.basePrice ?? 0),
      isVisibleInPos: Boolean(r.isVisibleInPos),
    }));
  }

  @Post('rates/upsert')
  async upsertStoreRate(
    @Req() req: any,
    @Headers('authorization') authHeader: string | undefined,
    @Body()
    body: {
      categoryId: string;
      garmentTypeId: string;
      serviceId: string;
      basePrice?: number;
      isVisibleInPos?: boolean;
    },
  ) {
    const claims = verifyRequestSession(req, authHeader);
    if (!body.categoryId || !body.garmentTypeId || !body.serviceId) {
      throw new BadRequestException('Category, Garment Type, and Garment Service are required.');
    }
    const basePrice =
      body.basePrice === undefined || body.basePrice === null ? 0 : Math.max(0, Number(body.basePrice));
    if (Number.isNaN(basePrice)) {
      throw new BadRequestException('Enter a valid price in ₹.');
    }

    const row = await this.prisma.storeServiceRate.upsert({
      where: {
        tenantId_categoryId_garmentTypeId_serviceId: {
          tenantId: claims.tenantId,
          categoryId: body.categoryId,
          garmentTypeId: body.garmentTypeId,
          serviceId: body.serviceId,
        },
      },
      update: {
        basePrice,
        ...(body.isVisibleInPos !== undefined ? { isVisibleInPos: Boolean(body.isVisibleInPos) } : {}),
      },
      create: {
        tenantId: claims.tenantId,
        categoryId: body.categoryId,
        garmentTypeId: body.garmentTypeId,
        serviceId: body.serviceId,
        basePrice,
        isVisibleInPos: body.isVisibleInPos !== false,
      },
      include: {
        category: true,
        garmentType: true,
        service: true,
      },
    });

    return {
      id: row.id,
      tenantId: row.tenantId,
      categoryId: row.categoryId,
      categoryName: row.category?.name || '',
      garmentTypeId: row.garmentTypeId,
      garmentTypeName: row.garmentType?.name || '',
      serviceId: row.serviceId,
      serviceName: row.service?.name || '',
      basePrice: Number(row.basePrice ?? 0),
      isVisibleInPos: Boolean(row.isVisibleInPos),
    };
  }

  @Patch('rates/:id')
  async updateStoreRate(
    @Req() req: any,
    @Headers('authorization') authHeader: string | undefined,
    @Param('id') id: string,
    @Body() body: { basePrice?: number; isVisibleInPos?: boolean },
  ) {
    const claims = verifyRequestSession(req, authHeader);
    const existing = await this.prisma.storeServiceRate.findFirst({
      where: { id, tenantId: claims.tenantId },
    });
    if (!existing) throw new NotFoundException('Store service rate not found.');

    const patch: any = {};
    if (body.basePrice !== undefined && !Number.isNaN(Number(body.basePrice))) {
      patch.basePrice = Math.max(0, Number(body.basePrice));
    }
    if (body.isVisibleInPos !== undefined) {
      patch.isVisibleInPos = Boolean(body.isVisibleInPos);
    }

    const updated = await this.prisma.storeServiceRate.update({
      where: { id },
      data: patch,
      include: {
        category: true,
        garmentType: true,
        service: true,
      },
    });

    return {
      id: updated.id,
      tenantId: updated.tenantId,
      categoryId: updated.categoryId,
      categoryName: updated.category?.name || '',
      garmentTypeId: updated.garmentTypeId,
      garmentTypeName: updated.garmentType?.name || '',
      serviceId: updated.serviceId,
      serviceName: updated.service?.name || '',
      basePrice: Number(updated.basePrice ?? 0),
      isVisibleInPos: Boolean(updated.isVisibleInPos),
    };
  }

  @Get('services')
  async listServices(
    @Req() req: any,
    @Headers('authorization') authHeader?: string,
    @Query('activeOnly') activeOnly?: string,
  ) {
    const claims = verifyRequestSession(req, authHeader);
    const services = await this.prisma.service.findMany({
      where: {
        tenantId: claims.tenantId,
        ...(activeOnly === 'true' ? { isActive: true } : {}),
        NOT: { itemName: { startsWith: '[ARCHIVED] ' } },
      },
      orderBy: [{ isActive: 'desc' }, { itemName: 'asc' }],
    });
    return services.map((s) => this.mapServiceDto(s));
  }

  @Post('services')
  async createService(
    @Req() req: any,
    @Headers('authorization') authHeader: string | undefined,
    @Body()
    body: {
      name?: string;
      itemName?: string;
      serviceType?: string;
      category?: string;
      basePrice?: number;
      isActive?: boolean;
    },
  ) {
    const claims = verifyRequestSession(req, authHeader);
    const itemName = (body.itemName || body.name || '').trim();
    const serviceType = (body.serviceType || body.category || 'Dry Clean').trim();
    const category = (body.category || "Men's Wear").trim();
    const rawPrice =
      body.basePrice === undefined || body.basePrice === null ? 0 : Number(body.basePrice);

    if (!itemName) throw new BadRequestException('Garment / service item name is required.');
    if (Number.isNaN(rawPrice) || rawPrice < 0) {
      throw new BadRequestException('Enter a valid price in ₹.');
    }

    const created = await this.prisma.service.create({
      data: {
        tenantId: claims.tenantId,
        itemName,
        serviceType,
        category,
        basePrice: rawPrice,
        isActive: body.isActive !== false,
      },
    });
    return this.mapServiceDto(created);
  }

  @Patch('services/:id')
  async updateService(
    @Req() req: any,
    @Headers('authorization') authHeader: string | undefined,
    @Param('id') id: string,
    @Body()
    body: {
      name?: string;
      itemName?: string;
      serviceType?: string;
      category?: string;
      basePrice?: number;
      isActive?: boolean;
    },
  ) {
    const claims = verifyRequestSession(req, authHeader);
    const existing = await this.prisma.service.findFirst({
      where: { id, tenantId: claims.tenantId },
    });
    if (!existing) throw new NotFoundException('Service item not found.');

    const patch: any = {};
    const nextItemName = (body.itemName || body.name || '').trim();
    if (nextItemName) patch.itemName = nextItemName;
    if (body.serviceType !== undefined && body.serviceType.trim()) {
      patch.serviceType = body.serviceType.trim();
    }
    if (body.category !== undefined && body.category.trim()) {
      patch.category = body.category.trim();
      if (!body.serviceType) patch.serviceType = body.category.trim();
    }
    if (body.basePrice !== undefined && !Number.isNaN(Number(body.basePrice))) {
      patch.basePrice = Math.max(0, Number(body.basePrice));
    }
    if (body.isActive !== undefined) patch.isActive = Boolean(body.isActive);

    const updated = await this.prisma.service.update({
      where: { id },
      data: patch,
    });
    return this.mapServiceDto(updated);
  }

  @Delete('services/:id')
  async deleteService(
    @Req() req: any,
    @Headers('authorization') authHeader: string | undefined,
    @Param('id') id: string,
  ) {
    const claims = verifyRequestSession(req, authHeader);
    const existing = await this.prisma.service.findFirst({
      where: { id, tenantId: claims.tenantId },
    });
    if (!existing) throw new NotFoundException('Service item not found.');

    const usageCount = await this.prisma.orderItem.count({
      where: { serviceId: id },
    });

    if (usageCount === 0) {
      await this.prisma.service.delete({ where: { id } });
      return { deleted: true, archived: false };
    }

    await this.prisma.service.update({
      where: { id },
      data: {
        isActive: false,
        itemName: existing.itemName.startsWith('[ARCHIVED] ')
          ? existing.itemName
          : `[ARCHIVED] ${existing.itemName}`,
      },
    });

    return {
      deleted: true,
      archived: true,
      message: 'Removed from pricing catalog (archived for existing invoices).',
    };
  }

  @Get('analytics')
  async getAnalytics(@Req() req: any, @Headers('authorization') authHeader?: string) {
    const claims = verifyRequestSession(req, authHeader);
    const tenantId = claims.tenantId;

    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);

    const [orders, staff, tenant] = await Promise.all([
      this.prisma.order.findMany({
        where: { tenantId, status: { not: 'CANCELLED' } },
        select: {
          totalAmount: true,
          paidAmount: true,
          status: true,
          paymentMode: true,
          createdAt: true,
        },
      }),
      this.prisma.user.findMany({
        where: { tenantId },
        select: { id: true, name: true, phone: true, role: true, isActive: true },
        orderBy: { createdAt: 'asc' },
      }),
      this.prisma.tenant.findUnique({ where: { id: tenantId } }),
    ]);

    const todayOrders = orders.filter((o) => new Date(o.createdAt) >= todayStart);
    const todayRevenue = todayOrders.reduce((sum, o) => sum + Number(o.paidAmount), 0);
    const totalRevenue = orders.reduce((sum, o) => sum + Number(o.paidAmount), 0);
    const pendingBalance = orders.reduce(
      (sum, o) => sum + Math.max(0, Number(o.totalAmount) - Number(o.paidAmount)),
      0,
    );

    return {
      todayOrdersCount: todayOrders.length,
      todayRevenue,
      totalOrdersCount: orders.length,
      totalRevenue,
      pendingBalance,
      readyCount: orders.filter((o) => o.status === 'READY').length,
      inShopCount: orders.filter((o) => o.status === 'RECEIVED' || o.status === 'IN_PROCESS').length,
      staff,
      waQuotaMonthly: tenant?.waQuotaMonthly || 800,
    };
  }

  @Get('reports')
  async getStoreReports(
    @Req() req: any,
    @Headers('authorization') authHeader?: string,
    @Query('range') rawRange?: string,
    @Query('startDate') rawStart?: string,
    @Query('endDate') rawEnd?: string,
  ) {
    const claims = verifyRequestSession(req, authHeader);
    if (claims.role !== 'OWNER' && claims.role !== 'SUPER_ADMIN') {
      throw new ForbiddenException('Reports & Store Insights are available to Store Owners.');
    }

    const tenantId = claims.tenantId;
    const range: ReportRange = (
      ['weekly', 'monthly', 'quarterly', 'yearly', 'custom'].includes((rawRange || '').toLowerCase())
        ? (rawRange || '').toLowerCase()
        : 'monthly'
    ) as ReportRange;

    const now = new Date();
    let end = new Date(now);
    end.setHours(23, 59, 59, 999);

    let start = new Date(now);
    start.setHours(0, 0, 0, 0);

    if (range === 'weekly') {
      start.setDate(start.getDate() - 6);
    } else if (range === 'monthly') {
      start.setDate(start.getDate() - 29);
    } else if (range === 'quarterly') {
      start.setDate(start.getDate() - 89);
    } else if (range === 'yearly') {
      start = new Date(now.getFullYear(), now.getMonth() - 11, 1, 0, 0, 0, 0);
    } else if (range === 'custom') {
      if (!rawStart || !rawEnd) {
        throw new BadRequestException('Please provide both startDate and endDate for custom reports.');
      }
      const parsedStart = new Date(`${rawStart}T00:00:00`);
      const parsedEnd = new Date(`${rawEnd}T23:59:59.999`);
      if (Number.isNaN(parsedStart.getTime()) || Number.isNaN(parsedEnd.getTime())) {
        throw new BadRequestException('Invalid custom date format.');
      }
      if (parsedStart > parsedEnd) {
        throw new BadRequestException('Start date cannot be after end date.');
      }
      start = parsedStart;
      end = parsedEnd;
    }

    const windowMs = Math.max(86400000, end.getTime() - start.getTime() + 1);
    const prevEnd = new Date(start.getTime() - 1);
    const prevStart = new Date(prevEnd.getTime() - windowMs + 1);
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0, 0);

    const [allOrders, tenant, waSentInRange, waSentThisMonth] = await Promise.all([
      this.prisma.order.findMany({
        where: { tenantId },
        include: {
          customer: true,
          items: { include: { service: true } },
        },
        orderBy: { createdAt: 'asc' },
      }),
      this.prisma.tenant.findUnique({ where: { id: tenantId } }),
      this.prisma.whatsAppLog.count({
        where: {
          tenantId,
          status: { in: ['SENT', 'DELIVERED', 'READ'] },
          createdAt: { gte: start, lte: end },
        },
      }),
      this.prisma.whatsAppLog.count({
        where: {
          tenantId,
          status: { in: ['SENT', 'DELIVERED', 'READ'] },
          createdAt: { gte: monthStart },
        },
      }),
    ]);

    const inWindow = (dt: Date, s: Date, e: Date) => dt >= s && dt <= e;
    const currentAll = allOrders.filter((o) => inWindow(new Date(o.createdAt), start, end));
    const prevAll = allOrders.filter((o) => inWindow(new Date(o.createdAt), prevStart, prevEnd));
    const currentValid = currentAll.filter((o) => o.status !== 'CANCELLED');
    const prevValid = prevAll.filter((o) => o.status !== 'CANCELLED');

    const pctDelta = (curr: number, prev: number): number | null => {
      if (prev === 0) return curr > 0 ? 100 : 0;
      return Math.round(((curr - prev) / prev) * 100);
    };

    const grossBilled = currentValid.reduce((s, o) => s + Number(o.totalAmount || 0), 0);
    const prevGrossBilled = prevValid.reduce((s, o) => s + Number(o.totalAmount || 0), 0);
    const collectedRevenue = currentValid.reduce((s, o) => s + Number(o.paidAmount || 0), 0);
    const prevCollectedRevenue = prevValid.reduce((s, o) => s + Number(o.paidAmount || 0), 0);
    const pendingBalance = currentValid.reduce(
      (s, o) => s + Math.max(0, Number(o.totalAmount || 0) - Number(o.paidAmount || 0)),
      0,
    );
    const unpaidOrdersCount = currentValid.filter(
      (o) => Number(o.totalAmount || 0) - Number(o.paidAmount || 0) > 0,
    ).length;

    const orderCount = currentValid.length;
    const prevOrderCount = prevValid.length;
    const totalGarments = currentValid.reduce(
      (s, o) => s + o.items.reduce((acc, i) => acc + i.quantity, 0),
      0,
    );
    const prevGarments = prevValid.reduce(
      (s, o) => s + o.items.reduce((acc, i) => acc + i.quantity, 0),
      0,
    );
    const avgOrderValue = orderCount > 0 ? Math.round(grossBilled / orderCount) : 0;
    const prevAvgOrderValue = prevOrderCount > 0 ? Math.round(prevGrossBilled / prevOrderCount) : 0;
    const collectionRate = grossBilled > 0 ? Math.round((collectedRevenue / grossBilled) * 100) : 100;

    let upiAmount = 0;
    let upiCount = 0;
    let cashAmount = 0;
    let cashCount = 0;

    for (const o of currentValid) {
      const paid = Number(o.paidAmount || 0);
      if (paid <= 0) continue;
      if ((o.paymentMode || '').toUpperCase() === 'UPI') {
        upiAmount += paid;
        upiCount += 1;
      } else {
        cashAmount += paid;
        cashCount += 1;
      }
    }

    const spanDays = Math.max(1, Math.round(windowMs / 86400000));
    const bucketMode: 'day' | 'week' | 'month' =
      range === 'yearly' || spanDays > 180
        ? 'month'
        : range === 'quarterly' || spanDays > 45
          ? 'week'
          : 'day';

    const bucketsMap = new Map<
      string,
      { key: string; label: string; billed: number; collected: number; orders: number; garments: number }
    >();

    const formatBucket = (d: Date): { key: string; label: string } => {
      if (bucketMode === 'month') {
        const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
        const label = d.toLocaleDateString('en-IN', { month: 'short', year: '2-digit' });
        return { key, label };
      }
      if (bucketMode === 'week') {
        const copy = new Date(d);
        const day = copy.getDay();
        const diff = copy.getDate() - day + (day === 0 ? -6 : 1);
        copy.setDate(diff);
        const key = copy.toISOString().split('T')[0];
        const label = copy.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' });
        return { key, label };
      }
      const key = d.toISOString().split('T')[0];
      const label = d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' });
      return { key, label };
    };

    const cursor = new Date(start);
    while (cursor <= end) {
      const { key, label } = formatBucket(cursor);
      if (!bucketsMap.has(key)) {
        bucketsMap.set(key, { key, label, billed: 0, collected: 0, orders: 0, garments: 0 });
      }
      if (bucketMode === 'month') {
        cursor.setMonth(cursor.getMonth() + 1, 1);
      } else if (bucketMode === 'week') {
        cursor.setDate(cursor.getDate() + 7);
      } else {
        cursor.setDate(cursor.getDate() + 1);
      }
    }

    for (const o of currentValid) {
      const { key, label } = formatBucket(new Date(o.createdAt));
      const existing = bucketsMap.get(key) || {
        key,
        label,
        billed: 0,
        collected: 0,
        orders: 0,
        garments: 0,
      };
      existing.billed += Number(o.totalAmount || 0);
      existing.collected += Number(o.paidAmount || 0);
      existing.orders += 1;
      existing.garments += o.items.reduce((s, i) => s + i.quantity, 0);
      bucketsMap.set(key, existing);
    }

    const trendSeries = Array.from(bucketsMap.values());

    const lifetimeOrderCountByCustomer = new Map<string, number>();
    const firstOrderDateByCustomer = new Map<string, Date>();
    for (const o of allOrders) {
      if (o.status === 'CANCELLED') continue;
      lifetimeOrderCountByCustomer.set(
        o.customerId,
        (lifetimeOrderCountByCustomer.get(o.customerId) || 0) + 1,
      );
      const dt = new Date(o.createdAt);
      const prevFirst = firstOrderDateByCustomer.get(o.customerId);
      if (!prevFirst || dt < prevFirst) {
        firstOrderDateByCustomer.set(o.customerId, dt);
      }
    }

    const periodCustomerSpend = new Map<
      string,
      { id: string; name: string; phone: string; orders: number; garments: number; spend: number; isRepeat: boolean }
    >();

    for (const o of currentValid) {
      const totalLifetime = lifetimeOrderCountByCustomer.get(o.customerId) || 1;
      const entry = periodCustomerSpend.get(o.customerId) || {
        id: o.customerId,
        name: o.customer?.name || 'Customer',
        phone: o.customer?.phone || '',
        orders: 0,
        garments: 0,
        spend: 0,
        isRepeat: totalLifetime > 1,
      };
      entry.orders += 1;
      entry.garments += o.items.reduce((s, i) => s + i.quantity, 0);
      entry.spend += Number(o.totalAmount || 0);
      periodCustomerSpend.set(o.customerId, entry);
    }

    const uniqueCustomers = periodCustomerSpend.size;
    let repeatCustomers = 0;
    let newCustomers = 0;
    for (const c of periodCustomerSpend.values()) {
      const firstDt = firstOrderDateByCustomer.get(c.id);
      if (firstDt && firstDt >= start && firstDt <= end && c.orders === 1) {
        newCustomers += 1;
      } else {
        repeatCustomers += 1;
      }
    }
    const repeatRate = uniqueCustomers > 0 ? Math.round((repeatCustomers / uniqueCustomers) * 100) : 0;

    const topCustomers = Array.from(periodCustomerSpend.values())
      .sort((a, b) => b.spend - a.spend)
      .slice(0, 5);

    const garmentStats = new Map<
      string,
      { serviceId: string; itemName: string; serviceType: string; pieces: number; revenue: number; orders: number }
    >();
    const serviceTypeStats = new Map<string, { serviceType: string; pieces: number; revenue: number }>();

    let expressOrdersCount = 0;
    let expressRevenue = 0;

    for (const o of currentValid) {
      let orderHasExpress = false;
      for (const item of o.items) {
        const cleanName = (item.service?.itemName || 'Garment').replace(/^\[ARCHIVED\]\s*/, '');
        const svcType = item.service?.serviceType || item.service?.category || 'Dry Clean';
        const lineRev = Number(item.unitPrice || 0) * item.quantity;

        const g = garmentStats.get(item.serviceId) || {
          serviceId: item.serviceId,
          itemName: cleanName,
          serviceType: svcType,
          pieces: 0,
          revenue: 0,
          orders: 0,
        };
        g.pieces += item.quantity;
        g.revenue += lineRev;
        g.orders += 1;
        garmentStats.set(item.serviceId, g);

        const st = serviceTypeStats.get(svcType) || { serviceType: svcType, pieces: 0, revenue: 0 };
        st.pieces += item.quantity;
        st.revenue += lineRev;
        serviceTypeStats.set(svcType, st);

        if ((item.itemNotes || '').toLowerCase().includes('express') || Number(o.expressFee || 0) > 0) {
          orderHasExpress = true;
        }
      }
      if (orderHasExpress) {
        expressOrdersCount += 1;
        expressRevenue += Number(o.totalAmount || 0);
      }
    }

    const topGarments = Array.from(garmentStats.values())
      .sort((a, b) => b.revenue - a.revenue)
      .slice(0, 6);

    const categoryBreakdown = Array.from(serviceTypeStats.values()).sort(
      (a, b) => b.revenue - a.revenue,
    );

    const dayNames = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
    const dayCounts = new Array(7).fill(0);
    const slotCounts: Record<string, number> = {
      'Morning (8 AM – 12 PM)': 0,
      'Afternoon (12 PM – 4 PM)': 0,
      'Evening (4 PM – 8 PM)': 0,
      'Night (8 PM+)': 0,
    };

    for (const o of currentValid) {
      const dt = new Date(o.createdAt);
      dayCounts[dt.getDay()] += 1;
      const hr = dt.getHours();
      if (hr < 12) slotCounts['Morning (8 AM – 12 PM)'] += 1;
      else if (hr < 16) slotCounts['Afternoon (12 PM – 4 PM)'] += 1;
      else if (hr < 20) slotCounts['Evening (4 PM – 8 PM)'] += 1;
      else slotCounts['Night (8 PM+)'] += 1;
    }

    let peakDay = '—';
    let peakDayOrders = 0;
    dayCounts.forEach((cnt, idx) => {
      if (cnt > peakDayOrders) {
        peakDayOrders = cnt;
        peakDay = dayNames[idx];
      }
    });

    let peakTimeSlot = '—';
    let peakSlotOrders = 0;
    Object.entries(slotCounts).forEach(([slot, cnt]) => {
      if (cnt > peakSlotOrders) {
        peakSlotOrders = cnt;
        peakTimeSlot = slot;
      }
    });

    const threeDaysAgo = new Date(now.getTime() - 3 * 86400000);
    const liveInProcess = allOrders.filter(
      (o) => o.status === 'RECEIVED' || o.status === 'IN_PROCESS',
    ).length;
    const liveReadyOrders = allOrders.filter((o) => o.status === 'READY');
    const agingReadyOrders = liveReadyOrders.filter((o) => new Date(o.createdAt) <= threeDaysAgo);

    const deliveredInPeriod = currentValid.filter((o) => o.status === 'DELIVERED');
    const onTimeDelivered = deliveredInPeriod.filter(
      (o) => !o.deliveredAt || new Date(o.deliveredAt) <= new Date(o.expectedDeliveryAt),
    ).length;
    const onTimeRate =
      deliveredInPeriod.length > 0
        ? Math.round((onTimeDelivered / deliveredInPeriod.length) * 100)
        : 100;

    const cancelledCount = currentAll.filter((o) => o.status === 'CANCELLED').length;

    const insights: Array<{ type: 'positive' | 'warning' | 'opportunity'; title: string; detail: string }> = [];

    if (agingReadyOrders.length > 0) {
      const agingDue = agingReadyOrders.reduce(
        (s, o) => s + Math.max(0, Number(o.totalAmount || 0) - Number(o.paidAmount || 0)),
        0,
      );
      insights.push({
        type: 'warning',
        title: `${agingReadyOrders.length} order${agingReadyOrders.length > 1 ? 's' : ''} waiting on racks for 3+ days`,
        detail: `₹${agingDue.toLocaleString('en-IN')} in pickup balance is tied up on racks. Send a WhatsApp pickup reminder from Orders & Racks to free rack space and collect cash.`,
      });
    }

    if (pendingBalance > 0) {
      insights.push({
        type: 'opportunity',
        title: `₹${pendingBalance.toLocaleString('en-IN')} pending across ${unpaidOrdersCount} order${unpaidOrdersCount > 1 ? 's' : ''}`,
        detail: `Collecting a 50% advance at Counter Billing improves cashflow and encourages faster customer pickups.`,
      });
    }

    if (repeatRate >= 40 && uniqueCustomers > 0) {
      insights.push({
        type: 'positive',
        title: `Strong customer loyalty (${repeatRate}% repeat rate)`,
        detail: `${repeatCustomers} of ${uniqueCustomers} active customers returned for repeat service. Keep sending timely WhatsApp ready alerts to retain them.`,
      });
    } else if (uniqueCustomers > 0) {
      insights.push({
        type: 'opportunity',
        title: `Grow repeat visits (currently ${repeatRate}% repeat rate)`,
        detail: `Share each customer's digital receipt link on WhatsApp so they can track status and return effortlessly for their next wash.`,
      });
    }

    if (topGarments.length > 0) {
      const star = topGarments[0];
      const share = grossBilled > 0 ? Math.round((star.revenue / grossBilled) * 100) : 0;
      insights.push({
        type: 'positive',
        title: `Top revenue driver: ${star.itemName} (${star.serviceType})`,
        detail: `Generated ₹${star.revenue.toLocaleString('en-IN')} (${share}% of period sales across ${star.pieces} pieces). Highlighting add-on care for this item can boost ticket size.`,
      });
    }

    return {
      range,
      period: {
        startDate: start.toISOString(),
        endDate: end.toISOString(),
        bucketMode,
      },
      kpis: {
        grossBilled,
        grossBilledDelta: pctDelta(grossBilled, prevGrossBilled),
        collectedRevenue,
        collectedRevenueDelta: pctDelta(collectedRevenue, prevCollectedRevenue),
        pendingBalance,
        unpaidOrdersCount,
        collectionRate,
        orderCount,
        orderCountDelta: pctDelta(orderCount, prevOrderCount),
        totalGarments,
        totalGarmentsDelta: pctDelta(totalGarments, prevGarments),
        avgOrderValue,
        avgOrderValueDelta: pctDelta(avgOrderValue, prevAvgOrderValue),
      },
      payments: {
        upiAmount,
        upiCount,
        cashAmount,
        cashCount,
        upiSharePct:
          upiAmount + cashAmount > 0 ? Math.round((upiAmount / (upiAmount + cashAmount)) * 100) : 0,
      },
      operations: {
        liveInProcess,
        liveReadyCount: liveReadyOrders.length,
        agingReadyCount: agingReadyOrders.length,
        deliveredInPeriod: deliveredInPeriod.length,
        cancelledCount,
        onTimeRate,
      },
      smartMetrics: {
        uniqueCustomers,
        newCustomers,
        repeatCustomers,
        repeatRate,
        topCustomers,
        topGarments,
        categoryBreakdown,
        expressOrdersCount,
        expressRevenue,
        peakDay,
        peakDayOrders,
        peakTimeSlot,
        peakSlotOrders,
        waSentInRange,
        waSentThisMonth,
        waQuotaMonthly: tenant?.waQuotaMonthly || 800,
      },
      trendSeries,
      insights,
    };
  }
}