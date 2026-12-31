import { Injectable, OnApplicationBootstrap, OnModuleDestroy } from '@nestjs/common';
import { PrismaService } from '../../common/prisma/prisma.service';
import { runtimeCache } from '../../common/cache/runtime-cache';
import { AP_TS_GARMENTS_BY_CATEGORY } from '../../data/ap-ts-garment-catalog';

export interface BulkRateInput {
  categoryName: string;
  garmentTypeName: string;
  serviceName: string;
  basePrice: number;
  isVisibleInPos?: boolean;
}

export interface ServiceStateInput {
  id?: string;
  name: string;
  isActive: boolean;
}

export interface BillingRulesInput {
  expressFee?: number;
  gstEnabled?: boolean;
  gstRate?: number;
  gstInclusive?: boolean;
  dailyDeliverySlotLimit?: number;
  dailyExpressSlotLimit?: number;
}

export interface SaveConfigurationInput {
  serviceStates?: ServiceStateInput[];
  rates?: BulkRateInput[];
  billingRules?: BillingRulesInput;
}

interface StoreServiceSettingRecord {
  id: string;
  tenantId: string;
  serviceId: string;
  isEnabled: boolean;
}

export function toSlug(raw: string, fallbackPrefix = 'item'): string {
  const base = raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return base || `${fallbackPrefix}-${Date.now()}`;
}

@Injectable()
export class StoreService implements OnApplicationBootstrap, OnModuleDestroy {
  private warmupTimer: NodeJS.Timeout | null = null;

  constructor(private readonly prisma: PrismaService) {}

  onApplicationBootstrap(): void {
    this.warmupTimer = setTimeout(() => {
      this.warmupTimer = null;
      void this.warmGlobalCatalog().catch(() => {});
    }, 600);
    this.warmupTimer.unref?.();
  }

  onModuleDestroy(): void {
    if (this.warmupTimer) {
      clearTimeout(this.warmupTimer);
      this.warmupTimer = null;
    }
  }

  async warmGlobalCatalog() {
    await runtimeCache.getOrLoad('catalog:global:all', 300_000, async () => {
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
    });
  }

  private get storeServiceSettingDelegate() {
    const delegate = (this.prisma as unknown as {
      storeServiceSetting?: {
        findMany: (args: any) => Promise<StoreServiceSettingRecord[]>;
        upsert: (args: any) => Promise<StoreServiceSettingRecord>;
      };
    }).storeServiceSetting;

    if (delegate && typeof delegate.findMany === 'function' && typeof delegate.upsert === 'function') {
      return delegate;
    }

    return {
      findMany: async (): Promise<StoreServiceSettingRecord[]> => [],
      upsert: async (): Promise<StoreServiceSettingRecord> => ({
        id: '',
        tenantId: '',
        serviceId: '',
        isEnabled: false,
      }),
    };
  }

  async setGarmentServiceActive(
    serviceId: string | undefined,
    name: string,
    isActive: boolean,
    tenantId?: string,
  ) {
    const cleanName = String(name || '').trim();
    const target =
      (serviceId
        ? await this.prisma.garmentService
            .findUnique({ where: { id: serviceId } })
            .catch(() => null)
        : null) ||
      (cleanName
        ? await this.prisma.garmentService.findFirst({
            where: { name: { equals: cleanName, mode: 'insensitive' } },
          })
        : null);

    if (!target) {
      return null;
    }

    const nextEnabled = Boolean(isActive);

    if (tenantId) {
      await this.storeServiceSettingDelegate.upsert({
        where: {
          tenantId_serviceId: {
            tenantId,
            serviceId: target.id,
          },
        },
        update: { isEnabled: nextEnabled },
        create: {
          tenantId,
          serviceId: target.id,
          isEnabled: nextEnabled,
        },
      });

      if (!nextEnabled) {
        await this.prisma.storeServiceRate.updateMany({
          where: { tenantId, serviceId: target.id, isVisibleInPos: true },
          data: { isVisibleInPos: false },
        });
      }

      runtimeCache.invalidateTenant(tenantId);

      return {
        ...target,
        name: cleanName || target.name,
        isActive: nextEnabled,
      };
    }

    const updatedGlobal = await this.prisma.garmentService.update({
      where: { id: target.id },
      data: { isActive: nextEnabled },
    });
    runtimeCache.invalidateCatalogGlobal();
    return updatedGlobal;
  }

  async saveConfiguration(tenantId: string, input: SaveConfigurationInput) {
    const rateResult = await this.bulkUpsertRates(
      tenantId,
      input?.rates || [],
      input?.serviceStates || [],
    );

    let updatedTenant: any = null;
    if (input?.billingRules) {
      const rules = input.billingRules;
      const patch: Record<string, any> = {};
      if (rules.expressFee !== undefined && !Number.isNaN(Number(rules.expressFee))) {
        patch.expressFee = Math.max(0, Number(rules.expressFee));
      }
      if (rules.gstEnabled !== undefined) {
        patch.gstEnabled = Boolean(rules.gstEnabled);
      }
      if (rules.gstRate !== undefined && !Number.isNaN(Number(rules.gstRate))) {
        patch.gstRate = Math.min(28, Math.max(0, Number(rules.gstRate)));
      }
      if (rules.gstInclusive !== undefined) {
        patch.gstInclusive = Boolean(rules.gstInclusive);
      }
      if (
        rules.dailyDeliverySlotLimit !== undefined &&
        !Number.isNaN(Number(rules.dailyDeliverySlotLimit))
      ) {
        patch.dailyDeliverySlotLimit = Math.max(
          0,
          Math.floor(Number(rules.dailyDeliverySlotLimit)),
        );
      }
      if (
        rules.dailyExpressSlotLimit !== undefined &&
        !Number.isNaN(Number(rules.dailyExpressSlotLimit))
      ) {
        patch.dailyExpressSlotLimit = Math.max(
          0,
          Math.floor(Number(rules.dailyExpressSlotLimit)),
        );
      }

      if (Object.keys(patch).length > 0) {
        updatedTenant = await this.prisma.tenant.update({
          where: { id: tenantId },
          data: patch,
        });
      }
    }

    runtimeCache.invalidateTenant(tenantId);

    return {
      ...rateResult,
      tenant: updatedTenant,
    };
  }

  async bulkUpsertRates(
    tenantId: string,
    rates: BulkRateInput[],
    serviceStates: ServiceStateInput[] = [],
  ) {
    const rateList = Array.isArray(rates) ? rates : [];
    const stateList = Array.isArray(serviceStates) ? serviceStates : [];

    if (rateList.length === 0 && stateList.length === 0) {
      return { updated: 0, total: 0 };
    }

    const [
      existingCategories,
      existingGarments,
      existingServices,
      existingRates,
      existingSettings,
    ] = await Promise.all([
      this.prisma.garmentCategory.findMany(),
      this.prisma.garmentType.findMany(),
      this.prisma.garmentService.findMany(),
      this.prisma.storeServiceRate.findMany({ where: { tenantId } }),
      this.storeServiceSettingDelegate.findMany({ where: { tenantId } }),
    ]);

    type CategoryRow = (typeof existingCategories)[number];
    type GarmentRow = (typeof existingGarments)[number];
    type ServiceRow = (typeof existingServices)[number];
    type RateRow = (typeof existingRates)[number];

    const categoryByName = new Map<string, CategoryRow>(
      existingCategories.map((c) => [c.name.trim().toLowerCase(), c]),
    );
    const garmentByCatAndName = new Map<string, GarmentRow>(
      existingGarments.map((g) => [`${g.categoryId}::${g.name.trim().toLowerCase()}`, g]),
    );
    const serviceByName = new Map<string, ServiceRow>(
      existingServices.map((s) => [s.name.trim().toLowerCase(), s]),
    );
    const serviceById = new Map<string, ServiceRow>(
      existingServices.map((s) => [s.id, s]),
    );
    const rateByTuple = new Map<string, RateRow>(
      existingRates.map((r) => [`${r.categoryId}::${r.garmentTypeId}::${r.serviceId}`, r]),
    );
    const settingsByServiceId = new Map<string, StoreServiceSettingRecord>(
      existingSettings.map((st) => [st.serviceId, st]),
    );

    const explicitServiceActive = new Map<string, boolean>();
    const serviceIdByKey = new Map<string, string>();
    for (const st of stateList) {
      const cleanName = String(st.name || '').trim();
      const key = cleanName.toLowerCase();
      if (cleanName) {
        explicitServiceActive.set(key, Boolean(st.isActive));
      }
      if (st.id) {
        const matchedById = serviceById.get(String(st.id));
        if (matchedById) {
          const matchedKey = matchedById.name.trim().toLowerCase();
          explicitServiceActive.set(matchedKey, Boolean(st.isActive));
          serviceIdByKey.set(matchedKey, matchedById.id);
        }
      }
    }

    let processed = 0;
    const pendingUpdates = new Map<string, { id: string; basePrice: number; isVisibleInPos: boolean }>();
    const pendingCreates = new Map<
      string,
      {
        tenantId: string;
        categoryId: string;
        garmentTypeId: string;
        serviceId: string;
        basePrice: number;
        isVisibleInPos: boolean;
      }
    >();

    for (const item of rateList) {
      const catName = String(item.categoryName || '').trim();
      const garmentName = String(item.garmentTypeName || '').trim();
      const serviceName = String(item.serviceName || '').trim();
      if (!catName || !garmentName || !serviceName) continue;

      const basePrice = Math.max(0, Number(item.basePrice) || 0);
      const svcKey = serviceName.toLowerCase();
      const serviceAllowed = explicitServiceActive.has(svcKey)
        ? explicitServiceActive.get(svcKey)!
        : true;
      const isVisibleInPos = item.isVisibleInPos !== false && serviceAllowed;

      const catKey = catName.toLowerCase();
      let category = categoryByName.get(catKey);
      if (!category) {
        category = await this.prisma.garmentCategory.create({
          data: {
            name: catName,
            slug: toSlug(catName),
            sortOrder: categoryByName.size + 1,
            isActive: true,
          },
        });
        categoryByName.set(catKey, category);
      }

      const garmentKey = `${category.id}::${garmentName.toLowerCase()}`;
      let garment = garmentByCatAndName.get(garmentKey);
      if (!garment) {
        garment = await this.prisma.garmentType.create({
          data: {
            categoryId: category.id,
            name: garmentName,
            slug: toSlug(`${catName}-${garmentName}`),
            sortOrder: garmentByCatAndName.size + 1,
            isActive: true,
          },
        });
        garmentByCatAndName.set(garmentKey, garment);
      }

      let service = serviceByName.get(svcKey);
      if (!service) {
        service = await this.prisma.garmentService.create({
          data: {
            name: serviceName,
            slug: toSlug(serviceName),
            sortOrder: serviceByName.size + 1,
            isActive: true,
          },
        });
        serviceByName.set(svcKey, service);
        serviceById.set(service.id, service);
      }

      const rateKey = `${category.id}::${garment.id}::${service.id}`;
      const existingRate = rateByTuple.get(rateKey);

      if (existingRate) {
        const currentPrice = Number(existingRate.basePrice ?? 0);
        const currentVisible = Boolean(existingRate.isVisibleInPos);
        if (currentPrice !== basePrice || currentVisible !== isVisibleInPos) {
          pendingUpdates.set(existingRate.id, {
            id: existingRate.id,
            basePrice,
            isVisibleInPos,
          });
          rateByTuple.set(rateKey, {
            ...existingRate,
            basePrice: basePrice as any,
            isVisibleInPos,
          });
        }
      } else {
        pendingCreates.set(rateKey, {
          tenantId,
          categoryId: category.id,
          garmentTypeId: garment.id,
          serviceId: service.id,
          basePrice,
          isVisibleInPos,
        });
      }
    }

    const createRows = Array.from(pendingCreates.values());
    for (let i = 0; i < createRows.length; i += 250) {
      await this.prisma.storeServiceRate.createMany({
        data: createRows.slice(i, i + 250),
        skipDuplicates: true,
      });
    }
    processed += createRows.length;

    const updateRows = Array.from(pendingUpdates.values());
    for (let i = 0; i < updateRows.length; i += 20) {
      const chunk = updateRows.slice(i, i + 20);
      await Promise.all(
        chunk.map((row) =>
          this.prisma.storeServiceRate.update({
            where: { id: row.id },
            data: { basePrice: row.basePrice, isVisibleInPos: row.isVisibleInPos },
          }),
        ),
      );
    }
    processed += updateRows.length;

    for (const [svcKey, isEnabled] of explicitServiceActive.entries()) {
      const svcId = serviceIdByKey.get(svcKey) || serviceByName.get(svcKey)?.id;
      if (!svcId) continue;

      const existingSetting = settingsByServiceId.get(svcId);
      if (!existingSetting || Boolean(existingSetting.isEnabled) !== Boolean(isEnabled)) {
        const savedSetting = await this.storeServiceSettingDelegate.upsert({
          where: {
            tenantId_serviceId: {
              tenantId,
              serviceId: svcId,
            },
          },
          update: { isEnabled: Boolean(isEnabled) },
          create: {
            tenantId,
            serviceId: svcId,
            isEnabled: Boolean(isEnabled),
          },
        });
        settingsByServiceId.set(svcId, savedSetting);
        processed++;
      }

      if (!Boolean(isEnabled)) {
        await this.prisma.storeServiceRate.updateMany({
          where: { tenantId, serviceId: svcId, isVisibleInPos: true },
          data: { isVisibleInPos: false },
        });
      }
    }

    runtimeCache.invalidateTenant(tenantId);
    return { updated: processed, total: rateList.length };
  }

  async upsertStoreGarmentSetting(
    tenantId: string,
    garmentTypeId: string,
    patch: {
      isEnabled?: boolean;
      isPopular?: boolean | null;
      customImageUrl?: string | null;
    },
  ) {
    const existing = await this.prisma.garmentType.findUnique({
      where: { id: garmentTypeId },
      select: { id: true },
    });
    if (!existing) return null;

    const saved = await (this.prisma as any).storeGarmentSetting.upsert({
      where: {
        tenantId_garmentTypeId: { tenantId, garmentTypeId },
      },
      update: {
        ...(patch.isEnabled !== undefined ? { isEnabled: Boolean(patch.isEnabled) } : {}),
        ...(patch.isPopular !== undefined ? { isPopular: patch.isPopular } : {}),
        ...(patch.customImageUrl !== undefined
          ? { customImageUrl: patch.customImageUrl?.trim() || null }
          : {}),
      },
      create: {
        tenantId,
        garmentTypeId,
        isEnabled: patch.isEnabled !== undefined ? Boolean(patch.isEnabled) : true,
        ...(patch.isPopular !== undefined ? { isPopular: patch.isPopular } : {}),
        ...(patch.customImageUrl !== undefined
          ? { customImageUrl: patch.customImageUrl?.trim() || null }
          : {}),
      },
    });
    runtimeCache.invalidateTenant(tenantId);
    return saved;
  }

  async createCustomGarment(
    tenantId: string,
    input: {
      categoryName: string;
      garmentName: string;
      garmentNameTe?: string;
      imageUrl?: string;
      isPopular?: boolean;
      defaultTurnaroundDays?: number;
      rates: Array<{ serviceName: string; basePrice: number; isVisibleInPos?: boolean }>;
    },
  ) {
    const catName = String(input.categoryName || '').trim() || "Men's Wear";
    const garmentName = String(input.garmentName || '').trim();
    const garmentNameTe = String(input.garmentNameTe || '').trim() || null;
    const imageUrl = String(input.imageUrl || '').trim() || '/garments/shirt.webp';

    let category = await this.prisma.garmentCategory.findFirst({
      where: { name: { equals: catName, mode: 'insensitive' } },
    });
    if (!category) {
      category = await this.prisma.garmentCategory.create({
        data: {
          name: catName,
          slug: toSlug(catName),
          sortOrder: (await this.prisma.garmentCategory.count()) + 1,
          isActive: true,
        },
      });
    }

    let garment = await this.prisma.garmentType.findFirst({
      where: {
        categoryId: category.id,
        name: { equals: garmentName, mode: 'insensitive' },
      },
    });

    if (!garment) {
      const slugBase = toSlug(`${catName}-${garmentName}`);
      const slugConflict = await this.prisma.garmentType.findFirst({
        where: { categoryId: category.id, slug: slugBase },
      });
      const finalSlug = slugConflict ? `${slugBase}-${Date.now().toString().slice(-4)}` : slugBase;
      garment = await (this.prisma.garmentType as any).create({
        data: {
          categoryId: category.id,
          name: garmentName,
          nameTe: garmentNameTe,
          slug: finalSlug,
          imageUrl,
          isPopular: Boolean(input.isPopular),
          defaultTurnaroundDays: Math.max(0, Number(input.defaultTurnaroundDays ?? 2)),
          sortOrder: (await this.prisma.garmentType.count()) + 1,
          isActive: true,
        },
      });
    } else if (garmentNameTe || imageUrl || input.isPopular !== undefined) {
      await (this.prisma as any).storeGarmentSetting.upsert({
        where: { tenantId_garmentTypeId: { tenantId, garmentTypeId: garment.id } },
        update: {
          isEnabled: true,
          ...(input.isPopular !== undefined ? { isPopular: Boolean(input.isPopular) } : {}),
          ...(input.imageUrl?.trim() ? { customImageUrl: input.imageUrl.trim() } : {}),
        },
        create: {
          tenantId,
          garmentTypeId: garment.id,
          isEnabled: true,
          ...(input.isPopular !== undefined ? { isPopular: Boolean(input.isPopular) } : {}),
          ...(input.imageUrl?.trim() ? { customImageUrl: input.imageUrl.trim() } : {}),
        },
      });
    }

    const rateResult = await this.bulkUpsertRates(
      tenantId,
      (input.rates || []).map((r) => ({
        categoryName: category!.name,
        garmentTypeName: garment!.name,
        serviceName: r.serviceName,
        basePrice: r.basePrice,
        isVisibleInPos: r.isVisibleInPos !== false,
      })),
    );

    runtimeCache.invalidateCatalogGlobal();
    runtimeCache.invalidateTenant(tenantId);
    return { garment, category, ...rateResult };
  }

  async seedDefaultRatesForTenant(tenantId: string) {
    const [categories, garments, services] = await Promise.all([
      this.prisma.garmentCategory.findMany(),
      this.prisma.garmentType.findMany(),
      this.prisma.garmentService.findMany(),
    ]);
    const catBySlug = new Map(categories.map((c) => [c.slug, c.id]));
    const svcBySlug = new Map(services.map((s) => [s.slug, s.id]));
    const gtByCatAndSlug = new Map(
      garments.map((g) => [`${g.categoryId}::${g.slug}`, g.id]),
    );
    const gtByCatAndName = new Map(
      garments.map((g) => [`${g.categoryId}::${g.name.trim().toLowerCase()}`, g.id]),
    );

    const rows: Array<{
      tenantId: string;
      categoryId: string;
      garmentTypeId: string;
      serviceId: string;
      basePrice: number;
      isVisibleInPos: boolean;
    }> = [];

    for (const [catSlug, items] of Object.entries(AP_TS_GARMENTS_BY_CATEGORY)) {
      const categoryId = catBySlug.get(catSlug);
      if (!categoryId) continue;
      for (const item of items) {
        const garmentTypeId =
          gtByCatAndSlug.get(`${categoryId}::${item.slug}`) ||
          gtByCatAndName.get(`${categoryId}::${item.name.trim().toLowerCase()}`);
        if (!garmentTypeId) continue;
        for (const svcSlug of item.serviceSlugs) {
          const serviceId = svcBySlug.get(svcSlug);
          if (!serviceId) continue;
          rows.push({
            tenantId,
            categoryId,
            garmentTypeId,
            serviceId,
            basePrice: 0,
            isVisibleInPos: true,
          });
        }
      }
    }

    for (let i = 0; i < rows.length; i += 500) {
      await this.prisma.storeServiceRate.createMany({
        data: rows.slice(i, i + 500),
        skipDuplicates: true,
      });
    }
    return { seeded: rows.length };
  }
}
