import { PrismaClient } from '@prisma/client';
import * as bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

export const DEFAULT_INDIAN_CATALOG = [
  { category: "Men's Wear", itemName: '2-Piece Suit', serviceType: 'Dry Clean', basePrice: 0 },
  { category: "Men's Wear", itemName: '3-Piece Tuxedo', serviceType: 'Dry Clean', basePrice: 0 },
  { category: "Men's Wear", itemName: 'Blazer / Coat', serviceType: 'Dry Clean', basePrice: 0 },
  { category: "Men's Wear", itemName: 'Formal Shirt', serviceType: 'Dry Clean', basePrice: 0 },
  { category: "Men's Wear", itemName: 'Shirt / T-Shirt', serviceType: 'Wash & Iron', basePrice: 0 },
  { category: "Men's Wear", itemName: 'Shirt / T-Shirt', serviceType: 'Steam Iron', basePrice: 0 },
  { category: "Men's Wear", itemName: 'Trousers / Jeans', serviceType: 'Dry Clean', basePrice: 0 },
  { category: "Men's Wear", itemName: 'Trousers / Jeans', serviceType: 'Wash & Iron', basePrice: 0 },
  { category: "Men's Wear", itemName: 'Kurta Pyjama', serviceType: 'Dry Clean', basePrice: 0 },
  { category: "Women's Wear", itemName: 'Silk Saree', serviceType: 'Dry Clean', basePrice: 0 },
  { category: "Women's Wear", itemName: 'Silk Saree', serviceType: 'Rolling & Polish', basePrice: 0 },
  { category: "Women's Wear", itemName: 'Heavy Lehenga', serviceType: 'Dry Clean', basePrice: 0 },
  { category: 'Household & Linen', itemName: 'Double Blanket', serviceType: 'Dry Clean', basePrice: 0 },
  { category: 'Household & Linen', itemName: 'Curtain (Per Panel)', serviceType: 'Dry Clean', basePrice: 0 },
  { category: 'Footwear & Bags', itemName: 'Sneakers / Shoes', serviceType: 'Shoe Cleaning', basePrice: 0 },
];

const MASTER_CATEGORIES = [
  { slug: 'mens-wear', name: "Men's Wear", sortOrder: 1 },
  { slug: 'womens-wear', name: "Women's Wear", sortOrder: 2 },
  { slug: 'kids-wear', name: 'Kids Wear', sortOrder: 3 },
  { slug: 'household-linen', name: 'Household & Linen', sortOrder: 4 },
  { slug: 'premium-care', name: 'Premium & Specialty Care', sortOrder: 5 },
  { slug: 'footwear-bags', name: 'Footwear & Bags', sortOrder: 6 },
  { slug: 'alterations-repairs', name: 'Alterations & Repairs', sortOrder: 7 },
  { slug: 'convenience-addons', name: 'Convenience & Add-ons', sortOrder: 8 },
];

const MASTER_SERVICES = [
  { slug: 'dry-clean', name: 'Dry Clean', description: 'Solvent-based dry cleaning for structured & delicate garments', sortOrder: 1 },
  { slug: 'wash-and-iron', name: 'Wash & Iron', description: 'Complete wash cycle with crisp steam pressing', sortOrder: 2 },
  { slug: 'wash-and-fold', name: 'Wash & Fold', description: 'Hygienic wash, tumble dry, and neat folding', sortOrder: 3 },
  { slug: 'steam-iron', name: 'Steam Iron', description: 'Wrinkle removal using pressurized garment steam', sortOrder: 4 },
  { slug: 'regular-iron', name: 'Regular Iron', description: 'Standard counter press for daily wear', sortOrder: 5 },
  { slug: 'rolling-and-polish', name: 'Rolling & Polish', description: 'Traditional saree rolling and fabric polish finish', sortOrder: 6 },
  { slug: 'starch-and-finish', name: 'Starch & Finish', description: 'Light, medium, or crisp starch finish for cottons', sortOrder: 7 },
  { slug: 'stain-removal', name: 'Stain Removal', description: 'Targeted spot treatment for oil, ink, wine, and food stains', sortOrder: 8 },
  { slug: 'bridal-wedding-care', name: 'Bridal / Wedding Care', description: 'Delicate hand-care for zari, zardozi, sequins, and heavy couture', sortOrder: 9 },
  { slug: 'leather-suede-care', name: 'Leather & Suede Care', description: 'Specialized conditioning and cleaning for leather & suede', sortOrder: 10 },
  { slug: 'shoe-cleaning', name: 'Shoe Cleaning', description: 'Deep sole, upper, and lace cleaning for footwear', sortOrder: 11 },
  { slug: 'bag-cleaning', name: 'Bag Cleaning', description: 'Interior & exterior cleaning for handbags, totes, and backpacks', sortOrder: 12 },
  { slug: 'sanitization-odor', name: 'Sanitization & Odor Removal', description: 'Hygienic sanitizing treatment and freshness finish', sortOrder: 13 },
  { slug: 'alteration-stitching', name: 'Stitching & Alterations', description: 'Seam repair, hemming, zip replacement, and button fixing', sortOrder: 14 },
  { slug: 'express-priority', name: 'Express Priority', description: 'Priority turnaround processing', sortOrder: 15 },
];

const MASTER_TYPES_BY_CATEGORY: Record<
  string,
  Array<{ slug: string; name: string; defaultTurnaroundDays: number; serviceSlugs: string[] }>
> = {
  'mens-wear': [
    { slug: 'shirt-tshirt', name: 'Shirt / T-Shirt', defaultTurnaroundDays: 2, serviceSlugs: ['wash-and-iron', 'wash-and-fold', 'steam-iron', 'regular-iron', 'starch-and-finish'] },
    { slug: 'formal-shirt', name: 'Formal Shirt', defaultTurnaroundDays: 2, serviceSlugs: ['dry-clean', 'wash-and-iron', 'steam-iron', 'starch-and-finish'] },
    { slug: 'trousers-jeans', name: 'Trousers / Jeans', defaultTurnaroundDays: 2, serviceSlugs: ['dry-clean', 'wash-and-iron', 'wash-and-fold', 'steam-iron', 'regular-iron'] },
    { slug: 'two-piece-suit', name: '2-Piece Suit', defaultTurnaroundDays: 3, serviceSlugs: ['dry-clean', 'steam-iron', 'stain-removal'] },
    { slug: 'three-piece-tuxedo', name: '3-Piece Tuxedo', defaultTurnaroundDays: 4, serviceSlugs: ['dry-clean', 'steam-iron', 'stain-removal'] },
    { slug: 'blazer-coat', name: 'Blazer / Coat', defaultTurnaroundDays: 3, serviceSlugs: ['dry-clean', 'steam-iron', 'stain-removal'] },
    { slug: 'kurta-pyjama', name: 'Kurta Pyjama', defaultTurnaroundDays: 2, serviceSlugs: ['dry-clean', 'wash-and-iron', 'steam-iron', 'starch-and-finish'] },
    { slug: 'sherwani-indo-western', name: 'Sherwani / Indo-Western', defaultTurnaroundDays: 4, serviceSlugs: ['dry-clean', 'bridal-wedding-care', 'steam-iron'] },
    { slug: 'jacket-hoodie', name: 'Jacket / Hoodie', defaultTurnaroundDays: 3, serviceSlugs: ['dry-clean', 'wash-and-fold', 'sanitization-odor'] },
  ],
  'womens-wear': [
    { slug: 'silk-saree', name: 'Silk Saree', defaultTurnaroundDays: 3, serviceSlugs: ['dry-clean', 'rolling-and-polish', 'steam-iron', 'stain-removal'] },
    { slug: 'banarasi-kanjeevaram-saree', name: 'Banarasi / Kanjeevaram Saree', defaultTurnaroundDays: 4, serviceSlugs: ['dry-clean', 'rolling-and-polish', 'bridal-wedding-care'] },
    { slug: 'georgette-chiffon-saree', name: 'Georgette / Chiffon Saree', defaultTurnaroundDays: 2, serviceSlugs: ['dry-clean', 'steam-iron', 'wash-and-iron'] },
    { slug: 'heavy-lehenga', name: 'Heavy Lehenga', defaultTurnaroundDays: 4, serviceSlugs: ['dry-clean', 'bridal-wedding-care', 'steam-iron'] },
    { slug: 'bridal-lehenga', name: 'Bridal Lehenga', defaultTurnaroundDays: 5, serviceSlugs: ['bridal-wedding-care', 'dry-clean', 'stain-removal'] },
    { slug: 'salwar-kameez-kurti', name: 'Salwar Kameez / Kurti', defaultTurnaroundDays: 2, serviceSlugs: ['dry-clean', 'wash-and-iron', 'steam-iron', 'starch-and-finish'] },
    { slug: 'gown-evening-dress', name: 'Gown / Evening Dress', defaultTurnaroundDays: 3, serviceSlugs: ['dry-clean', 'steam-iron', 'stain-removal'] },
    { slug: 'blouse-designer', name: 'Designer Blouse', defaultTurnaroundDays: 2, serviceSlugs: ['dry-clean', 'steam-iron', 'bridal-wedding-care'] },
  ],
  'kids-wear': [
    { slug: 'kids-shirt-frock', name: 'Kids Shirt / Frock', defaultTurnaroundDays: 2, serviceSlugs: ['wash-and-iron', 'wash-and-fold', 'dry-clean', 'steam-iron'] },
    { slug: 'kids-ethnic-suit', name: 'Kids Suit / Ethnic Wear', defaultTurnaroundDays: 3, serviceSlugs: ['dry-clean', 'steam-iron', 'wash-and-iron'] },
    { slug: 'school-uniform', name: 'School Uniform', defaultTurnaroundDays: 2, serviceSlugs: ['wash-and-iron', 'wash-and-fold', 'steam-iron', 'regular-iron'] },
    { slug: 'kids-blanket-towel', name: 'Kids Blanket / Hooded Towel', defaultTurnaroundDays: 2, serviceSlugs: ['wash-and-fold', 'dry-clean', 'sanitization-odor'] },
  ],
  'household-linen': [
    { slug: 'bedsheet', name: 'Bedsheet', defaultTurnaroundDays: 2, serviceSlugs: ['wash-and-iron', 'wash-and-fold', 'dry-clean', 'steam-iron'] },
    { slug: 'double-blanket', name: 'Double Blanket', defaultTurnaroundDays: 3, serviceSlugs: ['dry-clean', 'wash-and-fold', 'sanitization-odor'] },
    { slug: 'single-blanket', name: 'Single Blanket', defaultTurnaroundDays: 3, serviceSlugs: ['dry-clean', 'wash-and-fold', 'sanitization-odor'] },
    { slug: 'comforter-duvet', name: 'Comforter / Duvet', defaultTurnaroundDays: 3, serviceSlugs: ['dry-clean', 'wash-and-fold', 'sanitization-odor'] },
    { slug: 'curtain-per-panel', name: 'Curtain (Per Panel)', defaultTurnaroundDays: 3, serviceSlugs: ['dry-clean', 'wash-and-iron', 'steam-iron'] },
    { slug: 'pillow-cushion-cover', name: 'Pillow / Cushion Cover', defaultTurnaroundDays: 2, serviceSlugs: ['wash-and-fold', 'wash-and-iron', 'dry-clean'] },
    { slug: 'carpet-rug', name: 'Carpet / Rug', defaultTurnaroundDays: 5, serviceSlugs: ['dry-clean', 'sanitization-odor', 'stain-removal'] },
  ],
  'premium-care': [
    { slug: 'wedding-bridal-wear', name: 'Bridal / Wedding Couture', defaultTurnaroundDays: 5, serviceSlugs: ['bridal-wedding-care', 'dry-clean', 'steam-iron'] },
    { slug: 'leather-jacket', name: 'Leather Jacket', defaultTurnaroundDays: 5, serviceSlugs: ['leather-suede-care', 'sanitization-odor'] },
    { slug: 'suede-coat', name: 'Suede Coat', defaultTurnaroundDays: 5, serviceSlugs: ['leather-suede-care', 'stain-removal'] },
    { slug: 'cashmere-wool-shawl', name: 'Cashmere / Wool Shawl', defaultTurnaroundDays: 4, serviceSlugs: ['dry-clean', 'bridal-wedding-care', 'sanitization-odor'] },
  ],
  'footwear-bags': [
    { slug: 'sneakers-shoes', name: 'Sneakers / Shoes', defaultTurnaroundDays: 3, serviceSlugs: ['shoe-cleaning', 'sanitization-odor'] },
    { slug: 'leather-shoes-loafers', name: 'Leather Shoes / Loafers', defaultTurnaroundDays: 3, serviceSlugs: ['shoe-cleaning', 'leather-suede-care'] },
    { slug: 'suede-leather-boots', name: 'Suede / Leather Boots', defaultTurnaroundDays: 4, serviceSlugs: ['leather-suede-care', 'shoe-cleaning'] },
    { slug: 'handbag-tote', name: 'Handbag / Tote', defaultTurnaroundDays: 3, serviceSlugs: ['bag-cleaning', 'leather-suede-care'] },
    { slug: 'backpack-duffel', name: 'Backpack / Duffel Bag', defaultTurnaroundDays: 3, serviceSlugs: ['bag-cleaning', 'wash-and-fold', 'sanitization-odor'] },
  ],
  'alterations-repairs': [
    { slug: 'trouser-alteration', name: 'Trousers / Jeans', defaultTurnaroundDays: 2, serviceSlugs: ['alteration-stitching'] },
    { slug: 'shirt-alteration', name: 'Shirt', defaultTurnaroundDays: 2, serviceSlugs: ['alteration-stitching'] },
    { slug: 'saree-blouse-alteration', name: 'Saree / Blouse / Lehenga', defaultTurnaroundDays: 3, serviceSlugs: ['alteration-stitching', 'bridal-wedding-care'] },
  ],
  'convenience-addons': [
    { slug: 'express-turnaround', name: 'Express Turnaround', defaultTurnaroundDays: 1, serviceSlugs: ['express-priority'] },
  ],
};

async function seedMasterCatalog() {
  const categoryMap = new Map<string, string>();
  for (const cat of MASTER_CATEGORIES) {
    const record = await prisma.garmentCategory.upsert({
      where: { slug: cat.slug },
      update: { name: cat.name, sortOrder: cat.sortOrder, isActive: true },
      create: { slug: cat.slug, name: cat.name, sortOrder: cat.sortOrder, isActive: true },
    });
    categoryMap.set(cat.slug, record.id);
  }

  const serviceMap = new Map<string, string>();
  for (const svc of MASTER_SERVICES) {
    const record = await prisma.garmentService.upsert({
      where: { slug: svc.slug },
      update: {
        name: svc.name,
        description: svc.description,
        sortOrder: svc.sortOrder,
        isActive: true,
      },
      create: {
        slug: svc.slug,
        name: svc.name,
        description: svc.description,
        sortOrder: svc.sortOrder,
        isActive: true,
      },
    });
    serviceMap.set(svc.slug, record.id);
  }

  const rateCombinations: Array<{
    categoryId: string;
    garmentTypeId: string;
    serviceId: string;
  }> = [];

  for (const [catSlug, types] of Object.entries(MASTER_TYPES_BY_CATEGORY)) {
    const categoryId = categoryMap.get(catSlug);
    if (!categoryId) continue;

    for (let idx = 0; idx < types.length; idx += 1) {
      const t = types[idx];
      const typeRecord = await prisma.garmentType.upsert({
        where: { categoryId_slug: { categoryId, slug: t.slug } },
        update: {
          name: t.name,
          defaultTurnaroundDays: t.defaultTurnaroundDays,
          sortOrder: idx + 1,
          isActive: true,
        },
        create: {
          categoryId,
          slug: t.slug,
          name: t.name,
          defaultTurnaroundDays: t.defaultTurnaroundDays,
          sortOrder: idx + 1,
          isActive: true,
        },
      });

      for (const svcSlug of t.serviceSlugs) {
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
  }

  // Ensure all existing tenants have StoreServiceRate rows with basePrice: 0
  const tenants = await prisma.tenant.findMany({ select: { id: true } });
  for (const tenant of tenants) {
    if (rateCombinations.length > 0) {
      await prisma.storeServiceRate.createMany({
        data: rateCombinations.map((combo) => ({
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

  console.log('Seed completed. Super-Admin login: 9999999999 / admin123');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());