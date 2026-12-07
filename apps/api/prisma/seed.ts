import { PrismaClient } from '@prisma/client';
import * as bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

export const DEFAULT_INDIAN_CATALOG = [
  { category: 'Garments', itemName: '2-Piece Suit', serviceType: 'Dry Clean', basePrice: 350 },
  { category: 'Garments', itemName: 'Blazer / Coat', serviceType: 'Dry Clean', basePrice: 250 },
  { category: 'Garments', itemName: 'Formal Shirt', serviceType: 'Dry Clean', basePrice: 90 },
  { category: 'Garments', itemName: 'Trousers / Jeans', serviceType: 'Dry Clean', basePrice: 100 },
  { category: 'Indian Wear', itemName: 'Silk Saree', serviceType: 'Dry Clean', basePrice: 300 },
  { category: 'Indian Wear', itemName: 'Silk Saree', serviceType: 'Rolling & Polish', basePrice: 120 },
  { category: 'Indian Wear', itemName: 'Heavy Lehenga', serviceType: 'Dry Clean', basePrice: 650 },
  { category: 'Indian Wear', itemName: 'Kurta Pyjama', serviceType: 'Dry Clean', basePrice: 160 },
  { category: 'Daily Laundry', itemName: 'Shirt / T-Shirt', serviceType: 'Steam Press', basePrice: 25 },
  { category: 'Home', itemName: 'Double Blanket', serviceType: 'Dry Clean', basePrice: 400 },
  { category: 'Home', itemName: 'Curtain (Per Panel)', serviceType: 'Dry Clean', basePrice: 180 },
  { category: 'Accessories', itemName: 'Sneakers / Shoes', serviceType: 'Shoe Spa', basePrice: 350 },
];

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

  console.log('Seed completed. Super-Admin login: 9999999999 / admin123');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
