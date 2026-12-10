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
import { StoreService, BulkRateInput } from './store.service';

@Controller(['store', 'api/v1/store'])
export class StoreController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storeService: StoreService,
  ) {}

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
      upiId: tenant.upiVpa || tenant.upiId || '',
      upiVpa: tenant.upiVpa || tenant.upiId || '',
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
  async getStoreProfile(
    @Req() req: any,
    @Headers('authorization') authHeader?: string,
  ) {
    const claims = verifyRequestSession(req, authHeader);
    const tenant = await this.prisma.tenant.findUnique({
      where: { id: claims.tenantId },
    });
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

  @Get('settings')
  async getStoreSettings(
    @Req() req: any,
    @Headers('authorization') authHeader?: string,
  ) {
    return this.getStoreProfile(req, authHeader);
  }

  @Patch('settings')
  async updateStoreSettings(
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
    return this.updateStoreProfile(req, authHeader, body);
  }

  @Post('rates/bulk')
  async bulkUpsertRates(
    @Req() req: any,
    @Headers('authorization') authHeader: string | undefined,
    @Body() body: { rates?: BulkRateInput[] },
  ) {
    const claims = verifyRequestSession(req, authHeader);
    if (claims.role !== 'OWNER' && claims.role !== 'SUPER_ADMIN') {
      throw new ForbiddenException('Only Store Owners can update store rate cards.');
    }
    return this.storeService.bulkUpsertRates(claims.tenantId, body?.rates || []);
  }

  @Get('catalog-hierarchy')
  async getCatalogHierarchy(
    @Req() req: any,
    @Headers('authorization') authHeader?: string,
  ) {
    const claims = verifyRequestSession(req, authHeader);
    const categories = await this.prisma.garmentCategory.findMany({
      where: { isActive: true },
      orderBy: { sortOrder: 'asc' },
    });
    const garmentTypes = await this.prisma.garmentType.findMany({
      where: { isActive: true },
      orderBy: { sortOrder: 'asc' },
    });
    const services = await this.prisma.garmentService.findMany({
      where: { isActive: true },
      orderBy: { sortOrder: 'asc' },
    });
    const storeRates = await this.prisma.storeServiceRate.findMany({
      where: { tenantId: claims.tenantId },
      include: { category: true, garmentType: true, service: true },
      orderBy: { createdAt: 'asc' },
    });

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
    const updated = await this.prisma.service.update({ where: { id }, data: patch });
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
    const usageCount = await this.prisma.orderItem.count({ where: { serviceId: id } });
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
}