import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../common/prisma/prisma.service';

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
}

export interface SaveConfigurationInput {
  serviceStates?: ServiceStateInput[];
  rates?: BulkRateInput[];
  billingRules?: BillingRulesInput;
}

function toSlug(raw: string): string {
  const base = raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return base || `item-${Date.now()}`;
}

@Injectable()
export class StoreService {
  constructor(private readonly prisma: PrismaService) {}

  async setGarmentServiceActive(
    serviceId: string | undefined,
    name: string,
    isActive: boolean,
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

    return this.prisma.garmentService.update({
      where: { id: target.id },
      data: { isActive: Boolean(isActive) },
    });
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

      if (Object.keys(patch).length > 0) {
        updatedTenant = await this.prisma.tenant.update({
          where: { id: tenantId },
          data: patch,
        });
      }
    }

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
      existingLegacyServices,
    ] = await Promise.all([
      this.prisma.garmentCategory.findMany(),
      this.prisma.garmentType.findMany(),
      this.prisma.garmentService.findMany(),
      this.prisma.storeServiceRate.findMany({ where: { tenantId } }),
      this.prisma.service.findMany({ where: { tenantId } }),
    ]);

    const categoryByName = new Map(
      existingCategories.map((c) => [c.name.trim().toLowerCase(), c]),
    );
    const garmentByCatAndName = new Map(
      existingGarments.map((g) => [`${g.categoryId}::${g.name.trim().toLowerCase()}`, g]),
    );
    const serviceByName = new Map(
      existingServices.map((s) => [s.name.trim().toLowerCase(), s]),
    );
    const rateByTuple = new Map(
      existingRates.map((r) => [`${r.categoryId}::${r.garmentTypeId}::${r.serviceId}`, r]),
    );
    const legacyServiceByKey = new Map(
      existingLegacyServices.map((s) => [
        `${String(s.category || '').trim().toLowerCase()}::${String(s.itemName || '')
          .replace(/^\[ARCHIVED\]\s*/i, '')
          .trim()
          .toLowerCase()}::${String(s.serviceType || '').trim().toLowerCase()}`,
        s,
      ]),
    );

    const explicitServiceActive = new Map<string, boolean>();
    for (const st of stateList) {
      const cleanName = String(st.name || '').trim();
      if (!cleanName) continue;
      explicitServiceActive.set(cleanName.toLowerCase(), Boolean(st.isActive));
    }

    let processed = 0;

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
        const initialActive = explicitServiceActive.has(svcKey)
          ? explicitServiceActive.get(svcKey)!
          : true;
        service = await this.prisma.garmentService.create({
          data: {
            name: serviceName,
            slug: toSlug(serviceName),
            sortOrder: serviceByName.size + 1,
            isActive: initialActive,
          },
        });
        serviceByName.set(svcKey, service);
      }

      const rateKey = `${category.id}::${garment.id}::${service.id}`;
      const existingRate = rateByTuple.get(rateKey);

      if (existingRate) {
        const currentPrice = Number(existingRate.basePrice ?? 0);
        const currentVisible = Boolean(existingRate.isVisibleInPos);
        if (currentPrice !== basePrice || currentVisible !== isVisibleInPos) {
          const updated = await this.prisma.storeServiceRate.update({
            where: { id: existingRate.id },
            data: { basePrice, isVisibleInPos },
          });
          rateByTuple.set(rateKey, updated);
          processed++;
        }
      } else {
        const created = await this.prisma.storeServiceRate.create({
          data: {
            tenantId,
            categoryId: category.id,
            garmentTypeId: garment.id,
            serviceId: service.id,
            basePrice,
            isVisibleInPos,
          },
        });
        rateByTuple.set(rateKey, created);
        processed++;
      }

      const legacyKey = `${catKey}::${garmentName.toLowerCase()}::${svcKey}`;
      const existingLegacy = legacyServiceByKey.get(legacyKey);
      if (existingLegacy) {
        await this.prisma.service.update({
          where: { id: existingLegacy.id },
          data: {
            itemName: garmentName,
            serviceType: serviceName,
            category: catName,
            basePrice,
            isActive: isVisibleInPos,
          },
        });
      } else if (isVisibleInPos) {
        const createdLegacy = await this.prisma.service.create({
          data: {
            tenantId,
            itemName: garmentName,
            serviceType: serviceName,
            category: catName,
            basePrice,
            isActive: true,
          },
        });
        legacyServiceByKey.set(legacyKey, createdLegacy);
      }
    }

    for (const [svcKey, isActive] of explicitServiceActive.entries()) {
      const svc = serviceByName.get(svcKey);
      if (!svc) continue;
      if (Boolean(svc.isActive) !== Boolean(isActive)) {
        const updatedSvc = await this.prisma.garmentService.update({
          where: { id: svc.id },
          data: { isActive: Boolean(isActive) },
        });
        serviceByName.set(svcKey, updatedSvc);
        processed++;
      }
      if (!isActive) {
        await this.prisma.storeServiceRate.updateMany({
          where: { tenantId, serviceId: svc.id, isVisibleInPos: true },
          data: { isVisibleInPos: false },
        });
      }
    }

    return { updated: processed, total: rateList.length };
  }
}