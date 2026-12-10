#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(pwd)"
API_DIR="$ROOT_DIR/apps/api"
SCHEMA_FILE="$API_DIR/prisma/schema.prisma"
STORE_SERVICE="$API_DIR/src/modules/store/store.service.ts"

if [ ! -f "$SCHEMA_FILE" ]; then
  echo "Error: Could not find $SCHEMA_FILE. Run from /Users/rajugogula/Personal/vastradesk."
  exit 1
fi

echo "==> Detecting service model name in schema.prisma..."
SVC_PROP=$(node -e '
  const fs = require("fs");
  const schema = fs.readFileSync(process.argv[1], "utf8");
  if (/model\s+GarmentService\s*\{/i.test(schema)) {
    console.log("garmentService");
  } else if (/model\s+Service\s*\{/i.test(schema)) {
    console.log("service");
  } else {
    console.log("service");
  }
' "$SCHEMA_FILE")
echo "Using Prisma model property: tx.${SVC_PROP}"

echo "==> Writing clean store.service.ts matching schema relations..."
cat << TS_EOF > "$STORE_SERVICE"
import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../common/prisma/prisma.service';

export interface BulkRateInput {
  categoryName: string;
  garmentTypeName: string;
  serviceName: string;
  basePrice: number;
  isVisibleInPos?: boolean;
}

@Injectable()
export class StoreService {
  constructor(private readonly prisma: PrismaService) {}

  async getCatalogHierarchy(tenantId: string) {
    const rates = await this.prisma.storeServiceRate.findMany({
      where: { tenantId },
      include: {
        category: true,
        garmentType: true,
        service: true,
      },
      orderBy: [{ createdAt: 'asc' }],
    });

    return {
      rates: rates.map((r: any) => ({
        id: r.id,
        categoryName: r.category?.name ?? 'Men',
        garmentTypeName: r.garmentType?.name ?? "Men's Shirt",
        serviceName: r.service?.name ?? r.service?.serviceType ?? 'Steam Press',
        basePrice: Number(r.basePrice) || 0,
        isVisibleInPos: r.isVisibleInPos,
      })),
    };
  }

  async bulkUpsertRates(tenantId: string, incomingRates: BulkRateInput[]) {
    if (!Array.isArray(incomingRates) || incomingRates.length === 0) {
      return { updated: 0 };
    }

    return this.prisma.$transaction(async (tx: any) => {
      let count = 0;
      const svcModel = tx.${SVC_PROP};

      for (const item of incomingRates) {
        const categoryName = (item.categoryName || 'Men').trim();
        const garmentName = (item.garmentTypeName || "Men's Shirt").trim();
        const serviceName = (item.serviceName || 'Steam Press').trim();
        const basePrice = Math.max(0, Number(item.basePrice) || 0);
        const isVisibleInPos = item.isVisibleInPos !== false;

        let category = await tx.garmentCategory.findFirst({
          where: { name: { equals: categoryName, mode: 'insensitive' } },
        });
        if (!category) {
          category = await tx.garmentCategory.create({
            data: { name: categoryName },
          });
        }

        let garmentType = await tx.garmentType.findFirst({
          where: {
            categoryId: category.id,
            name: { equals: garmentName, mode: 'insensitive' },
          },
        });
        if (!garmentType) {
          garmentType = await tx.garmentType.create({
            data: {
              categoryId: category.id,
              name: garmentName,
            },
          });
        }

        let service = await svcModel.findFirst({
          where: { name: { equals: serviceName, mode: 'insensitive' } },
        });
        if (!service) {
          service = await svcModel.create({
            data: { name: serviceName },
          });
        }

        const existingRate = await tx.storeServiceRate.findFirst({
          where: {
            tenantId,
            categoryId: category.id,
            garmentTypeId: garmentType.id,
            serviceId: service.id,
          },
        });

        if (existingRate) {
          await tx.storeServiceRate.update({
            where: { id: existingRate.id },
            data: {
              basePrice,
              isVisibleInPos,
            },
          });
        } else {
          await tx.storeServiceRate.create({
            data: {
              tenantId,
              categoryId: category.id,
              garmentTypeId: garmentType.id,
              serviceId: service.id,
              basePrice,
              isVisibleInPos,
            },
          });
        }

        count += 1;
      }

      return { updated: count };
    });
  }
}
TS_EOF

echo "==> Running TypeScript check in apps/api..."
(cd "$API_DIR" && npx tsc --noEmit)

echo "==> Success! Zero TypeScript errors."
