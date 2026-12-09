import {
  Controller,
  Get,
  Post,
  Patch,
  Body,
  Param,
  Req,
  Headers,
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { randomBytes, scryptSync } from 'crypto';
import { PrismaService } from '../../common/prisma/prisma.service';
import { verifyRequestSession } from '../../common/auth/session.util';

const DEFAULT_ZERO_CATALOG = [
  { category: 'Garments', itemName: '2-Piece Suit', serviceType: 'Dry Clean', basePrice: 0 },
  { category: 'Garments', itemName: 'Blazer / Coat', serviceType: 'Dry Clean', basePrice: 0 },
  { category: 'Garments', itemName: 'Formal Shirt', serviceType: 'Dry Clean', basePrice: 0 },
  { category: 'Garments', itemName: 'Trousers / Jeans', serviceType: 'Dry Clean', basePrice: 0 },
  { category: 'Indian Wear', itemName: 'Silk Saree', serviceType: 'Dry Clean', basePrice: 0 },
  { category: 'Indian Wear', itemName: 'Silk Saree', serviceType: 'Rolling & Polish', basePrice: 0 },
  { category: 'Indian Wear', itemName: 'Heavy Lehenga', serviceType: 'Dry Clean', basePrice: 0 },
  { category: 'Indian Wear', itemName: 'Kurta Pyjama', serviceType: 'Dry Clean', basePrice: 0 },
  { category: 'Daily Laundry', itemName: 'Shirt / T-Shirt', serviceType: 'Steam Press', basePrice: 0 },
  { category: 'Home', itemName: 'Double Blanket', serviceType: 'Dry Clean', basePrice: 0 },
  { category: 'Home', itemName: 'Curtain (Per Panel)', serviceType: 'Dry Clean', basePrice: 0 },
  { category: 'Accessories', itemName: 'Sneakers / Shoes', serviceType: 'Shoe Spa', basePrice: 0 },
];

let bcryptLib: any = null;
try {
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  bcryptLib = require('bcryptjs');
} catch {
  bcryptLib = null;
}

function hashPassword(plain: string): string {
  if (bcryptLib) return bcryptLib.hashSync(plain, 10);
  const salt = randomBytes(16).toString('hex');
  return `scrypt:${salt}:${scryptSync(plain, salt, 64).toString('hex')}`;
}

function normalizePhone(raw: string): string {
  const digits = (raw || '').replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('91')) return digits.slice(2);
  if (digits.length === 11 && digits.startsWith('0')) return digits.slice(1);
  return digits;
}

@Controller(['admin', 'api/v1/admin'])
export class AdminController {
  constructor(private readonly prisma: PrismaService) {}

  private requireSuperAdmin(req: any, authHeader?: string) {
    const claims = verifyRequestSession(req, authHeader);
    if (String(claims.role || '').toUpperCase() !== 'SUPER_ADMIN') {
      throw new ForbiddenException('Super Admin access required.');
    }
    return claims;
  }

  private async generateNextStoreCode(): Promise<string> {
    const tenants = await this.prisma.tenant.findMany({
      select: { storeCode: true },
    });

    let maxNum = 0;
    const existingCodes = new Set<string>();

    for (const t of tenants) {
      const code = (t.storeCode || '').trim().toUpperCase();
      if (code) existingCodes.add(code);
      const match = code.match(/^ST(\d+)$/);
      if (match) {
        const parsed = parseInt(match[1], 10);
        if (!Number.isNaN(parsed) && parsed > maxNum) {
          maxNum = parsed;
        }
      }
    }

    let nextNum = Math.max(maxNum + 1, tenants.length + 1);
    let candidate = `ST${String(nextNum).padStart(2, '0')}`;
    while (existingCodes.has(candidate)) {
      nextNum += 1;
      candidate = `ST${String(nextNum).padStart(2, '0')}`;
    }
    return candidate;
  }

  @Get('next-store-code')
  async getNextStoreCode(@Req() req: any, @Headers('authorization') authHeader?: string) {
    this.requireSuperAdmin(req, authHeader);
    const nextStoreCode = await this.generateNextStoreCode();
    return { nextStoreCode };
  }

  @Get('tenants')
  async listTenants(@Req() req: any, @Headers('authorization') authHeader?: string) {
    this.requireSuperAdmin(req, authHeader);
    return this.prisma.tenant.findMany({
      include: {
        users: {
          where: { role: 'OWNER' },
          select: { id: true, name: true, phone: true, role: true, isActive: true, createdAt: true },
        },
        _count: { select: { orders: true, whatsappLogs: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  @Get('owners')
  async listRegisteredOwners(@Req() req: any, @Headers('authorization') authHeader?: string) {
    this.requireSuperAdmin(req, authHeader);
    const owners = await this.prisma.user.findMany({
      where: { role: 'OWNER' },
      include: {
        tenant: {
          include: {
            _count: { select: { orders: true, whatsappLogs: true } },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    return owners.map((o) => ({
      id: o.id,
      name: o.name,
      phone: o.phone,
      role: o.role,
      isActive: o.isActive,
      createdAt: o.createdAt,
      tenantId: o.tenantId,
      storeName: o.tenant?.name || 'Store',
      storeCode: o.tenant?.storeCode || '',
      upiId: (o.tenant as any)?.upiId || '',
      waQuotaMonthly: o.tenant?.waQuotaMonthly || 500,
      ordersCount: o.tenant?._count?.orders || 0,
      whatsappSentCount: o.tenant?._count?.whatsappLogs || 0,
    }));
  }

  @Post('tenants')
  async createTenant(
    @Req() req: any,
    @Headers('authorization') authHeader: string | undefined,
    @Body()
    body: {
      storeName?: string;
      storeCode?: string;
      ownerName?: string;
      ownerPhone?: string;
      ownerPassword?: string;
      upiId?: string;
    },
  ) {
    this.requireSuperAdmin(req, authHeader);

    const storeName = (body.storeName || '').trim();
    const ownerName = (body.ownerName || '').trim();
    const ownerPhone = normalizePhone(body.ownerPhone || '');
    const ownerPassword = (body.ownerPassword || 'Owner@123').trim();

    if (!storeName || !ownerName || ownerPhone.length < 10) {
      throw new BadRequestException(
        'Store name, owner name, and 10-digit mobile number are required.',
      );
    }
    if (ownerPassword.length < 6) {
      throw new BadRequestException('Initial owner password must be at least 6 characters.');
    }

    const existingPhone = await this.prisma.user.findFirst({ where: { phone: ownerPhone } });
    if (existingPhone) {
      throw new BadRequestException('A user with this mobile number already exists.');
    }

    const requestedCode = (body.storeCode || '').trim().toUpperCase();
    const storeCode = requestedCode || (await this.generateNextStoreCode());

    if (requestedCode) {
      const existingCode = await this.prisma.tenant.findFirst({ where: { storeCode } });
      if (existingCode) {
        throw new BadRequestException(`Store code "${storeCode}" is already in use.`);
      }
    }

    const tenant = await this.prisma.tenant.create({
      data: {
        name: storeName,
        storeCode,
        phone: ownerPhone,
        ...(body.upiId?.trim() ? { upiId: body.upiId.trim() } : {}),
        users: {
          create: {
            name: ownerName,
            phone: ownerPhone,
            role: 'OWNER',
            passwordHash: hashPassword(ownerPassword),
            isActive: true,
          },
        },
        services: {
          create: DEFAULT_ZERO_CATALOG.map((item) => ({
            category: item.category,
            itemName: item.itemName,
            serviceType: item.serviceType,
            basePrice: 0,
            isActive: true,
          })),
        },
      } as any,
      include: { users: true },
    });

    return { tenant, temporaryPassword: ownerPassword };
  }

  @Patch('tenants/:id')
  async updateTenant(
    @Req() req: any,
    @Headers('authorization') authHeader: string | undefined,
    @Param('id') id: string,
    @Body() body: { waQuotaMonthly?: number; name?: string; upiId?: string },
  ) {
    this.requireSuperAdmin(req, authHeader);
    return this.prisma.tenant.update({
      where: { id },
      data: {
        ...(body.waQuotaMonthly !== undefined ? { waQuotaMonthly: Number(body.waQuotaMonthly) } : {}),
        ...(body.name?.trim() ? { name: body.name.trim() } : {}),
        ...(body.upiId !== undefined ? { upiId: body.upiId.trim() || null } : {}),
      } as any,
    });
  }

  @Patch('users/:userId')
  async updateStoreOwner(
    @Req() req: any,
    @Headers('authorization') authHeader: string | undefined,
    @Param('userId') userId: string,
    @Body() body: { name?: string; phone?: string; isActive?: boolean },
  ) {
    this.requireSuperAdmin(req, authHeader);
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new NotFoundException('Store owner not found.');

    const patch: any = {};
    if (body.name !== undefined) {
      const trimmed = body.name.trim();
      if (!trimmed) throw new BadRequestException('Owner name cannot be empty.');
      patch.name = trimmed;
    }
    if (body.phone !== undefined) {
      const normalized = normalizePhone(body.phone);
      if (normalized.length < 10) {
        throw new BadRequestException('Enter a valid 10-digit mobile number.');
      }
      const conflict = await this.prisma.user.findFirst({
        where: { phone: normalized, id: { not: user.id } },
      });
      if (conflict) {
        throw new BadRequestException('Another account already uses this mobile number.');
      }
      patch.phone = normalized;
    }
    if (body.isActive !== undefined) {
      patch.isActive = Boolean(body.isActive);
    }

    return this.prisma.user.update({
      where: { id: userId },
      data: patch,
      select: { id: true, name: true, phone: true, role: true, isActive: true, tenantId: true },
    });
  }

  @Post('users/:userId/reset-password')
  async resetOwnerPassword(
    @Req() req: any,
    @Headers('authorization') authHeader: string | undefined,
    @Param('userId') userId: string,
    @Body() body: { newPassword?: string },
  ) {
    this.requireSuperAdmin(req, authHeader);
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new NotFoundException('User not found.');

    const newPassword = (body.newPassword || 'Owner@123').trim();
    if (newPassword.length < 6) {
      throw new BadRequestException('Password must be at least 6 characters.');
    }

    await this.prisma.user.update({
      where: { id: userId },
      data: { passwordHash: hashPassword(newPassword) },
    });

    return { success: true, name: user.name, phone: user.phone, newPassword };
  }
}