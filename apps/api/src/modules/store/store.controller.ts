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
import { runtimeCache } from '../../common/cache/runtime-cache';
import { hasActiveProSubscription } from '../../common/billing/entitlements.util';
import { AP_TS_SERVICES } from '../../data/ap-ts-garment-catalog';
import {
  StoreService,
  toSlug,
  BulkRateInput,
  ServiceStateInput,
  BillingRulesInput,
} from './store.service';

const CORE_SERVICE_SLUGS = new Set(AP_TS_SERVICES.map((s) => s.slug.toLowerCase()));
const CORE_SERVICE_NAMES = new Set(AP_TS_SERVICES.map((s) => s.name.trim().toLowerCase()));

function isCoreCatalogService(svc: { slug?: string | null; name?: string | null }): boolean {
  const slug = String(svc?.slug || '').trim().toLowerCase();
  const name = String(svc?.name || '').trim().toLowerCase();
  return CORE_SERVICE_SLUGS.has(slug) || CORE_SERVICE_NAMES.has(name);
}

@Controller(['store', 'api/v1/store'])
export class StoreController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storeService: StoreService,
  ) {}

  private get storeServiceSettingDelegate() {
    const delegate = (this.prisma as unknown as {
      storeServiceSetting?: {
        findMany: (args: any) => Promise<Array<{ serviceId: string; isEnabled: boolean }>>;
        upsert: (args: any) => Promise<any>;
      };
    }).storeServiceSetting;

    if (delegate && typeof delegate.findMany === 'function' && typeof delegate.upsert === 'function') {
      return delegate;
    }

    return {
      findMany: async (): Promise<Array<{ serviceId: string; isEnabled: boolean }>> => [],
      upsert: async (): Promise<any> => null,
    };
  }

  private resolveTargetTenantId(
    claims: any,
    explicitTenantId?: string,
    allowMissingForSuperAdmin = false,
  ): string | null {
    const requested = explicitTenantId?.trim();
    if (requested && String(claims?.role || '').toUpperCase() === 'SUPER_ADMIN') {
      return requested;
    }
    const tenantId = claims?.tenantId ? String(claims.tenantId) : null;
    if (!tenantId && !allowMissingForSuperAdmin) {
      throw new BadRequestException('No active store context selected.');
    }
    return tenantId;
  }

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
    const tier = String(tenant.planTier || 'TRIAL').toUpperCase();
    const waQuotaMonthly = Number(tenant.waQuotaMonthly ?? (tier === 'TRIAL' ? 150 : 800));
    const waUsedCurrent = Math.max(0, Number(tenant.waUsedCurrent ?? 0));
    const waAddonRemaining = Math.max(0, Number(tenant.waAddonRemaining ?? 0));
    const totalQuota = waQuotaMonthly + waAddonRemaining;
    const remainingQuota = Math.max(0, totalQuota - waUsedCurrent);

    return {
      id: tenant.id,
      name: tenant.name,
      storeCode: tenant.storeCode,
      upiId: tenant.upiVpa || tenant.upiId || '',
      upiVpa: tenant.upiVpa || tenant.upiId || '',
      phone: tenant.phone || '',
      address: tenant.address || '',
      pickupEnabled: Boolean(tenant.pickupEnabled),
      servicePincodes: Array.isArray(tenant.servicePincodes) ? tenant.servicePincodes : [],
      gstEnabled: Boolean(tenant.gstEnabled),
      gstin: tenant.gstin || '',
      gstRate: Number(tenant.gstRate ?? 18),
      gstInclusive: Boolean(tenant.gstInclusive),
      expressFee: Number(tenant.expressFee ?? 40),
      dailyDeliverySlotLimit: Math.max(0, Number(tenant.dailyDeliverySlotLimit ?? 0)),
      dailyExpressSlotLimit: Math.max(0, Number(tenant.dailyExpressSlotLimit ?? 0)),
      planTier: tier,
      subscriptionStatus:
        tenant.subscriptionStatus || (tier === 'TRIAL' ? 'TRIALING' : 'ACTIVE'),
      billingCycle: tenant.billingCycle || 'MONTHLY',
      trialEndsAt: tenant.trialEndsAt || null,
      currentPeriodStart: tenant.currentPeriodStart || null,
      currentPeriodEnd: tenant.currentPeriodEnd || null,
      maxStaffCount: tenant.maxStaffCount ?? (tier === 'PRO' ? 999 : tier === 'GROWTH' ? 5 : 1),
      waQuotaMonthly,
      waUsedCurrent,
      waAddonRemaining,
      totalQuota,
      remainingQuota,
      isFeedbackEnabled: hasActiveProSubscription(tenant),
    };
  }

  @Get('profile')
  async getStoreProfile(
    @Req() req: any,
    @Headers('authorization') authHeader?: string,
  ) {
    const claims = verifyRequestSession(req, authHeader);
    const tenantId = this.resolveTargetTenantId(
      claims,
      undefined,
      String(claims?.role || '').toUpperCase() === 'SUPER_ADMIN',
    );
    if (!tenantId) {
      return null;
    }

    return runtimeCache.getOrLoad(`store:profile:${tenantId}`, 300_000, async () => {
      const tenant = await this.prisma.tenant.findUnique({
        where: { id: tenantId },
      });
      if (!tenant) throw new NotFoundException('Store not found.');
      return this.serializeStoreProfile(tenant);
    });
  }

  private normalizeServicePincodes(raw?: string[] | string): string[] {
    const tokens = Array.isArray(raw)
      ? raw.flatMap((v) => String(v || '').split(/[\s,;]+/))
      : typeof raw === 'string'
        ? raw.split(/[\s,;]+/)
        : [];
    const seen = new Set<string>();
    const result: string[] = [];
    for (const token of tokens) {
      const clean = token.replace(/\D/g, '');
      if (clean.length === 6 && !seen.has(clean)) {
        seen.add(clean);
        result.push(clean);
      }
    }
    return result;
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
      pickupEnabled?: boolean;
      servicePincodes?: string[] | string;
      gstEnabled?: boolean;
      gstin?: string;
      gstRate?: number;
      gstInclusive?: boolean;
      expressFee?: number;
      dailyDeliverySlotLimit?: number;
      dailyExpressSlotLimit?: number;
    },
  ) {
    const claims = verifyRequestSession(req, authHeader);
    if (claims.role !== 'OWNER' && claims.role !== 'SUPER_ADMIN') {
      throw new ForbiddenException('Only Store Owners can update store settings.');
    }

    const tenantId = this.resolveTargetTenantId(claims);

    const patch: any = {};
    if (body.name?.trim()) patch.name = body.name.trim();
    const rawUpi = body.upiId !== undefined ? body.upiId : body.upiVpa;
    if (rawUpi !== undefined) patch.upiVpa = rawUpi.trim() || null;
    if (body.phone?.trim()) patch.phone = body.phone.trim();
    if (body.address !== undefined) patch.address = body.address.trim() || null;
    if (body.pickupEnabled !== undefined) patch.pickupEnabled = Boolean(body.pickupEnabled);
    if (body.servicePincodes !== undefined) {
      patch.servicePincodes = this.normalizeServicePincodes(body.servicePincodes);
    }
    if (body.gstEnabled !== undefined) patch.gstEnabled = Boolean(body.gstEnabled);
    if (body.gstin !== undefined) patch.gstin = body.gstin.trim().toUpperCase() || null;
    if (body.gstRate !== undefined && !Number.isNaN(Number(body.gstRate))) {
      patch.gstRate = Math.min(28, Math.max(0, Number(body.gstRate)));
    }
    if (body.gstInclusive !== undefined) patch.gstInclusive = Boolean(body.gstInclusive);
    if (body.expressFee !== undefined && !Number.isNaN(Number(body.expressFee))) {
      patch.expressFee = Math.max(0, Number(body.expressFee));
    }
    if (
      body.dailyDeliverySlotLimit !== undefined &&
      !Number.isNaN(Number(body.dailyDeliverySlotLimit))
    ) {
      patch.dailyDeliverySlotLimit = Math.max(
        0,
        Math.floor(Number(body.dailyDeliverySlotLimit)),
      );
    }
    if (
      body.dailyExpressSlotLimit !== undefined &&
      !Number.isNaN(Number(body.dailyExpressSlotLimit))
    ) {
      patch.dailyExpressSlotLimit = Math.max(
        0,
        Math.floor(Number(body.dailyExpressSlotLimit)),
      );
    }

    const updated = await this.prisma.tenant.update({
      where: { id: tenantId! },
      data: patch,
    });
    runtimeCache.invalidateTenant(tenantId!);
    runtimeCache.invalidatePrefix('public:stores');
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
      pickupEnabled?: boolean;
      servicePincodes?: string[] | string;
      gstEnabled?: boolean;
      gstin?: string;
      gstRate?: number;
      gstInclusive?: boolean;
      expressFee?: number;
      dailyDeliverySlotLimit?: number;
      dailyExpressSlotLimit?: number;
    },
  ) {
    return this.updateStoreProfile(req, authHeader, body);
  }

  @Post('configuration')
  async saveConfiguration(
    @Req() req: any,
    @Headers('authorization') authHeader: string | undefined,
    @Body()
    body: {
      tenantId?: string;
      serviceStates?: ServiceStateInput[];
      rates?: BulkRateInput[];
      billingRules?: BillingRulesInput;
    },
  ) {
    const claims = verifyRequestSession(req, authHeader);
    if (claims.role !== 'OWNER' && claims.role !== 'SUPER_ADMIN') {
      throw new ForbiddenException('Only Store Owners can update store configuration.');
    }

    const targetTenantId = this.resolveTargetTenantId(claims, body?.tenantId)!;

    const result = await this.storeService.saveConfiguration(targetTenantId, {
      serviceStates: body?.serviceStates || [],
      rates: body?.rates || [],
      billingRules: body?.billingRules,
    });

    runtimeCache.invalidateTenant(targetTenantId);

    return {
      ...result,
      billingRules: result.tenant ? this.serializeStoreProfile(result.tenant) : undefined,
    };
  }

  @Post('rates/bulk')
  async bulkUpsertRates(
    @Req() req: any,
    @Headers('authorization') authHeader: string | undefined,
    @Body()
    body: {
      tenantId?: string;
      rates?: BulkRateInput[];
      serviceStates?: ServiceStateInput[];
    },
  ) {
    const claims = verifyRequestSession(req, authHeader);
    if (claims.role !== 'OWNER' && claims.role !== 'SUPER_ADMIN') {
      throw new ForbiddenException('Only Store Owners can update store rate cards.');
    }

    const targetTenantId = this.resolveTargetTenantId(claims, body?.tenantId)!;

    const res = await this.storeService.bulkUpsertRates(
      targetTenantId,
      body?.rates || [],
      body?.serviceStates || [],
    );
    runtimeCache.invalidateTenant(targetTenantId);
    return res;
  }

  private get storeGarmentSettingDelegate() {
    const delegate = (this.prisma as any).storeGarmentSetting;
    if (delegate && typeof delegate.findMany === 'function') {
      return delegate;
    }
    return {
      findMany: async () => [],
    };
  }

  @Post('garments')
  async createCustomGarment(
    @Req() req: any,
    @Headers('authorization') authHeader: string | undefined,
    @Body()
    body: {
      categoryName?: string;
      garmentName?: string;
      garmentNameTe?: string;
      imageUrl?: string;
      isPopular?: boolean;
      defaultTurnaroundDays?: number;
      rates?: Array<{ serviceName: string; basePrice: number; isVisibleInPos?: boolean }>;
    },
  ) {
    const claims = verifyRequestSession(req, authHeader);
    if (claims.role !== 'OWNER' && claims.role !== 'SUPER_ADMIN') {
      throw new ForbiddenException('Only Store Owners can add custom garments.');
    }
    if (!body?.garmentName?.trim()) {
      throw new BadRequestException('Garment name is required.');
    }
    const created = await this.storeService.createCustomGarment(claims.tenantId, {
      categoryName: body.categoryName || "Men's Wear",
      garmentName: body.garmentName.trim(),
      garmentNameTe: body.garmentNameTe,
      imageUrl: body.imageUrl,
      isPopular: body.isPopular,
      defaultTurnaroundDays: body.defaultTurnaroundDays,
      rates: Array.isArray(body.rates) ? body.rates : [],
    });
    runtimeCache.invalidateCatalogGlobal();
    runtimeCache.invalidateTenant(claims.tenantId);
    return created;
  }

  @Patch('garments/:garmentTypeId')
  async updateStoreGarmentSetting(
    @Req() req: any,
    @Headers('authorization') authHeader: string | undefined,
    @Param('garmentTypeId') garmentTypeId: string,
    @Body()
    body: {
      isEnabled?: boolean;
      isPopular?: boolean | null;
      customImageUrl?: string | null;
    },
  ) {
    const claims = verifyRequestSession(req, authHeader);
    if (claims.role !== 'OWNER' && claims.role !== 'SUPER_ADMIN') {
      throw new ForbiddenException('Only Store Owners can update garment settings.');
    }
    const updated = await this.storeService.upsertStoreGarmentSetting(
      claims.tenantId,
      garmentTypeId,
      body || {},
    );
    if (!updated) throw new NotFoundException('Garment type not found.');
    runtimeCache.invalidateTenant(claims.tenantId);
    return updated;
  }

  @Get('services-catalog')
  async getServicesCatalog(
    @Req() req: any,
    @Headers('authorization') authHeader?: string,
  ) {
    const claims = verifyRequestSession(req, authHeader);
    const tenantId = this.resolveTargetTenantId(claims)!;
    return runtimeCache.getOrLoad(`store:services:${tenantId}`, 300_000, async () => {
      await this.storeService.warmGlobalCatalog();
      const globalCatalog = await runtimeCache.getOrLoad('catalog:global:all', 300_000, async () => ({
        categories: [] as any[],
        garmentTypes: [] as any[],
        services: [] as any[],
      }));
      const catalogServices = globalCatalog.services;
      const [storeSettings, tenantRateServices] = await Promise.all([
        this.storeServiceSettingDelegate.findMany({
          where: { tenantId },
          select: {
            serviceId: true,
            isEnabled: true,
            isHidden: true,
          },
        }),
        this.prisma.storeServiceRate.findMany({
          where: { tenantId },
          select: { serviceId: true },
          distinct: ['serviceId'],
        }),
      ]);

      const isNewTenant = storeSettings.length === 0;
      const settingByServiceId = new Map<string, { isEnabled: boolean; isHidden: boolean }>(
        storeSettings.map((row: any) => [
          row.serviceId,
          { isEnabled: Boolean(row.isEnabled), isHidden: Boolean(row.isHidden) },
        ]),
      );
      const rateServiceIds = new Set<string>(
        tenantRateServices.map((row: any) => String(row.serviceId)),
      );

      return (catalogServices as any[])
        .filter((svc) => {
          const setting = settingByServiceId.get(svc.id);
          if (setting?.isHidden) return false;
          // Standard platform services are visible to all stores; custom services created
          // by another tenant only appear for stores that explicitly created/enabled/priced them.
          if (isCoreCatalogService(svc)) return true;
          return Boolean(setting) || rateServiceIds.has(svc.id);
        })
        .map((svc) => {
          const setting = settingByServiceId.get(svc.id);
          const isCore = isCoreCatalogService(svc);
          return {
            ...svc,
            isCore,
            isActive: isNewTenant
              ? isCore
              : Boolean(setting?.isEnabled ?? false),
          };
        });
    });
  }

  @Get('rates')
  async getStoreRatesSection(
    @Req() req: any,
    @Headers('authorization') authHeader?: string,
  ) {
    const claims = verifyRequestSession(req, authHeader);
    const tenantId = this.resolveTargetTenantId(claims)!;
    return runtimeCache.getOrLoad(`store:rates:${tenantId}`, 300_000, async () => {
      await this.storeService.warmGlobalCatalog();
      const globalCatalog = await runtimeCache.getOrLoad('catalog:global:all', 300_000, async () => ({
        categories: [] as any[],
        garmentTypes: [] as any[],
        services: [] as any[],
      }));

      const [storeRates, garmentSettings] = await Promise.all([
        this.prisma.storeServiceRate.findMany({
          where: { tenantId },
          select: {
            id: true,
            tenantId: true,
            categoryId: true,
            garmentTypeId: true,
            serviceId: true,
            basePrice: true,
            isVisibleInPos: true,
            createdAt: true,
          },
          orderBy: { createdAt: 'asc' },
        }),
        this.storeGarmentSettingDelegate.findMany({
          where: { tenantId },
        }),
      ]);

      const catMap = new Map<string, any>((globalCatalog.categories as any[]).map((c) => [c.id, c]));
      const gtMap = new Map<string, any>((globalCatalog.garmentTypes as any[]).map((g) => [g.id, g]));
      const svcMap = new Map<string, any>((globalCatalog.services as any[]).map((s) => [s.id, s]));
      const gSettingMap = new Map<string, any>(
        (garmentSettings as any[]).map((s) => [s.garmentTypeId, s]),
      );

      return (storeRates as any[])
        .sort((a, b) => {
          const sa = gtMap.get(a.garmentTypeId)?.sortOrder ?? 9999;
          const sb = gtMap.get(b.garmentTypeId)?.sortOrder ?? 9999;
          if (sa !== sb) return sa - sb;
          return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
        })
        .map((r) => {
          const cat = catMap.get(r.categoryId);
          const gt = gtMap.get(r.garmentTypeId);
          const svc = svcMap.get(r.serviceId);
          const gs = gSettingMap.get(r.garmentTypeId);
          const isGarmentEnabled = gs ? Boolean(gs.isEnabled) : true;
          return {
            id: r.id,
            tenantId: r.tenantId,
            categoryId: r.categoryId,
            categoryName: cat?.name || '',
            categoryNameTe: cat?.nameTe || '',
            garmentTypeId: r.garmentTypeId,
            garmentTypeName: gt?.name || '',
            garmentTypeNameTe: gt?.nameTe || '',
            garmentSlug: gt?.slug || '',
            imageUrl: gs?.customImageUrl || gt?.imageUrl || '',
            isPopular:
              gs?.isPopular !== null && gs?.isPopular !== undefined
                ? Boolean(gs.isPopular)
                : Boolean(gt?.isPopular),
            isGarmentEnabled,
            defaultTurnaroundDays: gt?.defaultTurnaroundDays ?? 2,
            serviceId: r.serviceId,
            serviceName: svc?.name || '',
            serviceNameTe: svc?.nameTe || '',
            basePrice: Number(r.basePrice ?? 0),
            isVisibleInPos: Boolean(r.isVisibleInPos) && isGarmentEnabled,
          };
        });
    });
  }

  @Get('catalog-meta')
  async getCatalogMeta(
    @Req() req: any,
    @Headers('authorization') authHeader?: string,
  ) {
    const claims = verifyRequestSession(req, authHeader);
    const tenantId = this.resolveTargetTenantId(claims) || claims.tenantId;
    return runtimeCache.getOrLoad(`store:meta:${tenantId}`, 300_000, async () => {
      await this.storeService.warmGlobalCatalog();
      const globalCatalog = await runtimeCache.getOrLoad('catalog:global:all', 300_000, async () => ({
        categories: [] as any[],
        garmentTypes: [] as any[],
        services: [] as any[],
      }));
      const categories = globalCatalog.categories;
      const garmentTypes = globalCatalog.garmentTypes;
      const garmentSettings = await this.storeGarmentSettingDelegate.findMany({
        where: { tenantId },
      });

      const gSettingMap = new Map<string, any>(
        (garmentSettings as any[]).map((s) => [s.garmentTypeId, s]),
      );

      return {
        categories,
        garmentTypes: (garmentTypes as any[]).map((gt) => {
          const gs = gSettingMap.get(gt.id);
          return {
            ...gt,
            imageUrl: gs?.customImageUrl || gt.imageUrl || '',
            isPopular:
              gs?.isPopular !== null && gs?.isPopular !== undefined
                ? Boolean(gs.isPopular)
                : Boolean(gt.isPopular),
            isEnabled: gs ? Boolean(gs.isEnabled) : true,
          };
        }),
      };
    });
  }

  @Get('catalog-hierarchy')
  async getCatalogHierarchy(
    @Req() req: any,
    @Headers('authorization') authHeader?: string,
  ) {
    const claims = verifyRequestSession(req, authHeader);
    const tenantId = this.resolveTargetTenantId(claims) || claims.tenantId;
    return runtimeCache.getOrLoad(`store:hierarchy:${tenantId}`, 300_000, async () => {
      const [meta, services, rates] = await Promise.all([
        this.getCatalogMeta(req, authHeader),
        this.getServicesCatalog(req, authHeader),
        this.getStoreRatesSection(req, authHeader),
      ]);

      return {
        categories: meta.categories,
        garmentTypes: meta.garmentTypes,
        services,
        rates,
      };
    });
  }

  @Get('services')
  async listServices(
    @Req() req: any,
    @Headers('authorization') authHeader?: string,
    @Query('activeOnly') activeOnly?: string,
  ) {
    const claims = verifyRequestSession(req, authHeader);
    const tenantId = this.resolveTargetTenantId(claims)!;
    const services = await this.prisma.service.findMany({
      where: {
        tenantId,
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
    const tenantId = this.resolveTargetTenantId(claims)!;
    const serviceName = (body.name || body.serviceType || body.itemName || '').trim();
    if (!serviceName) {
      throw new BadRequestException('Service name is required.');
    }

    const activeFlag = body.isActive !== false;

    const existingGarmentService = await this.prisma.garmentService.findFirst({
      where: { name: { equals: serviceName, mode: 'insensitive' } },
    });

    const garmentService =
      existingGarmentService ||
      (await this.prisma.garmentService.create({
        data: {
          name: serviceName,
          slug: toSlug(serviceName, 'svc'),
          sortOrder: (await this.prisma.garmentService.count()) + 1,
          isActive: true,
        },
      }));

    await this.storeServiceSettingDelegate.upsert({
      where: {
        tenantId_serviceId: {
          tenantId,
          serviceId: garmentService.id,
        },
      },
      update: { isEnabled: activeFlag, isHidden: false },
      create: {
        tenantId,
        serviceId: garmentService.id,
        isEnabled: activeFlag,
        isHidden: false,
      },
    });

    runtimeCache.invalidateCatalogGlobal();
    runtimeCache.invalidateTenant(tenantId);

    return {
      ...garmentService,
      name: garmentService.name,
      serviceType: garmentService.name,
      isActive: activeFlag,
      basePrice: Number(body.basePrice ?? 0),
    };
  }

  @Patch('services/toggle')
  async toggleServiceState(
    @Req() req: any,
    @Headers('authorization') authHeader: string | undefined,
    @Body() body: { id?: string; name?: string; isActive?: boolean },
  ) {
    const claims = verifyRequestSession(req, authHeader);
    if (claims.role !== 'OWNER' && claims.role !== 'SUPER_ADMIN') {
      throw new ForbiddenException('Only Store Owners can update store services.');
    }
    const tenantId = this.resolveTargetTenantId(claims)!;
    const updated = await this.storeService.setGarmentServiceActive(
      body?.id,
      body?.name || '',
      Boolean(body?.isActive),
      tenantId,
    );
    if (!updated) throw new NotFoundException('Garment service not found.');
    runtimeCache.invalidateTenant(tenantId);
    return updated;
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
    const tenantId = this.resolveTargetTenantId(claims)!;

    const existing = await this.prisma.service.findFirst({
      where: { id, tenantId },
    });
    if (existing) {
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
      runtimeCache.invalidateTenant(tenantId);
      return this.mapServiceDto(updated);
    }

    const garmentSvc = await this.prisma.garmentService.findUnique({ where: { id } });
    if (!garmentSvc) throw new NotFoundException('Service item not found.');
    if (claims.role !== 'OWNER' && claims.role !== 'SUPER_ADMIN') {
      throw new ForbiddenException('Only Store Owners can update store services.');
    }

    const targetName = (body.name || body.itemName || body.serviceType || garmentSvc.name).trim();
    const nextActive = body.isActive !== undefined ? Boolean(body.isActive) : true;

    await this.storeServiceSettingDelegate.upsert({
      where: {
        tenantId_serviceId: {
          tenantId,
          serviceId: garmentSvc.id,
        },
      },
      update: { isEnabled: nextActive },
      create: {
        tenantId,
        serviceId: garmentSvc.id,
        isEnabled: nextActive,
      },
    });

    runtimeCache.invalidateTenant(tenantId);

    return {
      ...garmentSvc,
      name: targetName,
      isActive: nextActive,
    };
  }

  @Delete('rates/:id')
  async deleteStoreRate(
    @Req() req: any,
    @Headers('authorization') authHeader: string | undefined,
    @Param('id') id: string,
  ) {
    const claims = verifyRequestSession(req, authHeader);
    if (claims.role !== 'OWNER' && claims.role !== 'SUPER_ADMIN') {
      throw new ForbiddenException('Only Store Owners can delete pricing items.');
    }
    const tenantId = this.resolveTargetTenantId(claims)!;
    const existingRate = await this.prisma.storeServiceRate.findFirst({
      where: { id, tenantId },
    });
    if (!existingRate) throw new NotFoundException('Pricing item not found.');
    await this.prisma.storeServiceRate.delete({ where: { id } });
    runtimeCache.invalidateTenant(tenantId);
    return { deleted: true };
  }

  @Delete('services/:id')
  async deleteService(
    @Req() req: any,
    @Headers('authorization') authHeader: string | undefined,
    @Param('id') id: string,
  ) {
    const claims = verifyRequestSession(req, authHeader);
    const tenantId = this.resolveTargetTenantId(claims)!;
    const existing = await this.prisma.service.findFirst({
      where: { id, tenantId },
    });
    if (!existing) {
      const garmentSvc = await this.prisma.garmentService.findUnique({ where: { id } });
      if (!garmentSvc) throw new NotFoundException('Service item not found.');
      if (claims.role !== 'OWNER' && claims.role !== 'SUPER_ADMIN') {
        throw new ForbiddenException('Only Store Owners can delete store services.');
      }
      const existingSettingsCount = (
        await this.storeServiceSettingDelegate.findMany({
          where: { tenantId },
          select: { serviceId: true },
        })
      ).length;
      if (existingSettingsCount === 0) {
        const allServices = await this.prisma.garmentService.findMany({
          where: { isActive: true },
          select: { id: true, slug: true, name: true },
        });
        for (const s of allServices) {
          if (!isCoreCatalogService(s) && s.id !== id) continue;
          await this.storeServiceSettingDelegate.upsert({
            where: { tenantId_serviceId: { tenantId, serviceId: s.id } },
            update: {},
            create: {
              tenantId,
              serviceId: s.id,
              isEnabled: s.id !== id,
              isHidden: s.id === id,
            },
          });
        }
      } else {
        await this.storeServiceSettingDelegate.upsert({
          where: { tenantId_serviceId: { tenantId, serviceId: id } },
          update: { isEnabled: false, isHidden: true },
          create: { tenantId, serviceId: id, isEnabled: false, isHidden: true },
        });
      }
      await this.prisma.storeServiceRate.deleteMany({
        where: { tenantId, serviceId: id },
      });
      runtimeCache.invalidateTenant(tenantId);
      return { deleted: true, archived: false };
    }
    const usageCount = await this.prisma.orderItem.count({ where: { serviceId: id } });
    if (usageCount === 0) {
      await this.prisma.service.delete({ where: { id } });
      runtimeCache.invalidateTenant(tenantId);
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
    runtimeCache.invalidateTenant(tenantId);
    return {
      deleted: true,
      archived: true,
      message: 'Removed from pricing catalog (archived for existing invoices).',
    };
  }
}