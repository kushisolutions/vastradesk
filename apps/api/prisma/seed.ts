import { PrismaClient } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import {
  AP_TS_CATEGORIES,
  AP_TS_SERVICES,
  AP_TS_GARMENTS_BY_CATEGORY,
  EXISTING_GARMENT_PATCHES,
} from '../src/data/ap-ts-garment-catalog';

const prisma = new PrismaClient();

export async function seedMasterCatalog() {
  const categoryMap = new Map<string, string>();
  for (const cat of AP_TS_CATEGORIES) {
    const existingByName = await prisma.garmentCategory.findFirst({
      where: { name: { equals: cat.name, mode: 'insensitive' } },
    });
    const record = existingByName
      ? await prisma.garmentCategory.update({
          where: { id: existingByName.id },
          data: { name: cat.name, nameTe: cat.nameTe, sortOrder: cat.sortOrder, isActive: true },
        })
      : await prisma.garmentCategory.upsert({
          where: { slug: cat.slug },
          update: { name: cat.name, nameTe: cat.nameTe, sortOrder: cat.sortOrder, isActive: true },
          create: {
            slug: cat.slug,
            name: cat.name,
            nameTe: cat.nameTe,
            sortOrder: cat.sortOrder,
            isActive: true,
          },
        });
    categoryMap.set(cat.slug, record.id);
  }

  const serviceMap = new Map<string, string>();
  for (const svc of AP_TS_SERVICES) {
    const existingByName = await prisma.garmentService.findFirst({
      where: { name: { equals: svc.name, mode: 'insensitive' } },
    });
    const record = existingByName
      ? await prisma.garmentService.update({
          where: { id: existingByName.id },
          data: {
            name: svc.name,
            nameTe: svc.nameTe,
            description: svc.description,
            sortOrder: svc.sortOrder,
            isActive: true,
          },
        })
      : await prisma.garmentService.upsert({
          where: { slug: svc.slug },
          update: {
            name: svc.name,
            nameTe: svc.nameTe,
            description: svc.description,
            sortOrder: svc.sortOrder,
            isActive: true,
          },
          create: {
            slug: svc.slug,
            name: svc.name,
            nameTe: svc.nameTe,
            description: svc.description,
            sortOrder: svc.sortOrder,
            isActive: true,
          },
        });
    serviceMap.set(svc.slug, record.id);
  }
  await prisma.garmentService.updateMany({
    where: { slug: 'hot-water-clean', nameTe: null },
    data: { nameTe: 'వేడి నీటి శుభ్రత' },
  });

  // Patch existing legacy GarmentType entries with Telugu names, WebP images & popular flags
  const existingTypes = await prisma.garmentType.findMany();
  const existingByCatAndName = new Map<string, (typeof existingTypes)[number]>();
  for (const gt of existingTypes) {
    existingByCatAndName.set(`${gt.categoryId}::${gt.name.trim().toLowerCase()}`, gt);
    const patch = EXISTING_GARMENT_PATCHES[gt.slug];
    if (patch) {
      await prisma.garmentType.update({
        where: { id: gt.id },
        data: {
          nameTe: gt.nameTe || patch.nameTe,
          imageUrl: gt.imageUrl || `/garments/${patch.imageKey}.webp`,
          isPopular: patch.isPopular ?? gt.isPopular,
        },
      });
    }
  }

  const rateCombinations: Array<{
    categoryId: string;
    garmentTypeId: string;
    serviceId: string;
  }> = [];

  let globalSortOffset = 100;
  for (const [catSlug, items] of Object.entries(AP_TS_GARMENTS_BY_CATEGORY)) {
    const categoryId = categoryMap.get(catSlug);
    if (!categoryId) continue;

    for (let idx = 0; idx < items.length; idx += 1) {
      const item = items[idx];
      const imageUrl = `/garments/${item.imageKey}.webp`;
      const existingSameName = existingByCatAndName.get(
        `${categoryId}::${item.name.trim().toLowerCase()}`,
      );

      let typeRecord;
      if (existingSameName) {
        typeRecord = await prisma.garmentType.update({
          where: { id: existingSameName.id },
          data: {
            nameTe: item.nameTe,
            imageUrl: existingSameName.imageUrl || imageUrl,
            isPopular: Boolean(item.isPopular) || existingSameName.isPopular,
            defaultTurnaroundDays: item.defaultTurnaroundDays,
            isActive: true,
          },
        });
      } else {
        typeRecord = await prisma.garmentType.upsert({
          where: { categoryId_slug: { categoryId, slug: item.slug } },
          update: {
            name: item.name,
            nameTe: item.nameTe,
            imageUrl,
            isPopular: Boolean(item.isPopular),
            defaultTurnaroundDays: item.defaultTurnaroundDays,
            sortOrder: globalSortOffset + idx + 1,
            isActive: true,
          },
          create: {
            categoryId,
            slug: item.slug,
            name: item.name,
            nameTe: item.nameTe,
            imageUrl,
            isPopular: Boolean(item.isPopular),
            defaultTurnaroundDays: item.defaultTurnaroundDays,
            sortOrder: globalSortOffset + idx + 1,
            isActive: true,
          },
        });
        existingByCatAndName.set(
          `${categoryId}::${item.name.trim().toLowerCase()}`,
          typeRecord,
        );
      }

      for (const svcSlug of item.serviceSlugs) {
        const serviceId = serviceMap.get(svcSlug);
        if (serviceId) {
          rateCombinations.push({
            categoryId,
            garmentTypeId: typeRecord.id,
            serviceId,
          });
        }
      }
    }
    globalSortOffset += items.length + 10;
  }

  // Seed missing StoreServiceRate combinations for all existing tenants at basePrice: 0
  // Existing vendor-configured prices & visibility flags are NEVER overwritten!
  const tenants = await prisma.tenant.findMany({ select: { id: true } });
  const CHUNK_SIZE = 500;
  for (const tenant of tenants) {
    for (let i = 0; i < rateCombinations.length; i += CHUNK_SIZE) {
      const slice = rateCombinations.slice(i, i + CHUNK_SIZE);
      await prisma.storeServiceRate.createMany({
        data: slice.map((combo) => ({
          tenantId: tenant.id,
          categoryId: combo.categoryId,
          garmentTypeId: combo.garmentTypeId,
          serviceId: combo.serviceId,
          basePrice: 0,
          isVisibleInPos: true,
        })),
        skipDuplicates: true,
      });
    }
  }
}

async function main() {
  const passwordHash = await bcrypt.hash('admin123', 10);

  await prisma.user.upsert({
    where: { id: '00000000-0000-0000-0000-000000000001' },
    update: {},
    create: {
      id: '00000000-0000-0000-0000-000000000001',
      role: 'SUPER_ADMIN',
      name: 'Platform Super-Admin',
      phone: '9999999999',
      passwordHash,
    },
  });

  await seedMasterCatalog();

  const [catCount, gtCount, svcCount] = await Promise.all([
    prisma.garmentCategory.count(),
    prisma.garmentType.count(),
    prisma.garmentService.count(),
  ]);
  console.log(
    `AP/TS catalog seed completed: ${catCount} categories, ${gtCount} garment types, ${svcCount} services.`,
  );
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
