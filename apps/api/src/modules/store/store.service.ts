import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../common/prisma/prisma.service';

export interface BulkRateInput {
  categoryName: string;
  garmentTypeName: string;
  serviceName: string;
  basePrice: number;
  isVisibleInPos?: boolean;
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

  async bulkUpsertRates(tenantId: string, rates: BulkRateInput[]) {
    if (!Array.isArray(rates) || rates.length === 0) {
      return { updated: 0 };
    }

    // 1. Pre-load existing lookup tables once to avoid N+1 round-trips
    const existingCategories = await this.prisma.garmentCategory.findMany();
    const categoryByName = new Map(
      existingCategories.map((c) => [c.name.trim().toLowerCase(), c]),
    );

    const existingGarments = await this.prisma.garmentType.findMany();
    const garmentByCatAndName = new Map(
      existingGarments.map((g) => [`${g.categoryId}::${g.name.trim().toLowerCase()}`, g]),
    );

    const existingServices = await this.prisma.garmentService.findMany();
    const serviceByName = new Map(
      existingServices.map((s) => [s.name.trim().toLowerCase(), s]),
    );

    const existingRates = await this.prisma.storeServiceRate.findMany({
      where: { tenantId },
    });
    const rateByTuple = new Map(
      existingRates.map((r) => [`${r.categoryId}::${r.garmentTypeId}::${r.serviceId}`, r]),
    );

    let processed = 0;

    // 2. Upsert sequentially without a 5s interactive transaction timeout
    for (const item of rates) {
      const catName = String(item.categoryName || '').trim();
      const garmentName = String(item.garmentTypeName || '').trim();
      const serviceName = String(item.serviceName || '').trim();
      if (!catName || !garmentName || !serviceName) continue;

      const basePrice = Math.max(0, Number(item.basePrice) || 0);
      const isVisibleInPos = item.isVisibleInPos !== false;

      // Ensure Category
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

      // Ensure GarmentType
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

      // Ensure GarmentService
      const svcKey = serviceName.toLowerCase();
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
      }

      // Update or Create StoreServiceRate only if new or changed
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
    }

    return { updated: processed, total: rates.length };
  }
}