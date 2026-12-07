import { Controller, Get, Post, Patch, Body, Param, UseGuards, BadRequestException } from '@nestjs/common';
import { randomBytes } from 'crypto';
import * as bcrypt from 'bcryptjs';
import { PrismaService } from '../../common/prisma/prisma.service';
import { JwtAuthGuard } from '../../common/auth/jwt-auth.guard';
import { RolesGuard } from '../../common/auth/roles.guard';
import { Roles } from '../../common/auth/roles.decorator';
import { DEFAULT_INDIAN_CATALOG } from '../../../prisma/seed';

@Controller('api/v1/admin')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('SUPER_ADMIN')
export class AdminController {
  constructor(private readonly prisma: PrismaService) {}

  @Get('tenants')
  async listTenants() {
    const tenants = await this.prisma.tenant.findMany({
      orderBy: { createdAt: 'desc' },
      include: {
        _count: { select: { orders: true, customers: true, users: true } },
        orders: {
          orderBy: { createdAt: 'desc' },
          take: 1,
          select: { createdAt: true },
        },
      },
    });

    const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
    return tenants.map((t) => {
      const lastOrderAt = t.orders[0]?.createdAt ?? null;
      const isChurnRisk = t.status === 'ACTIVE' && (!lastOrderAt || lastOrderAt < sevenDaysAgo);
      return {
        id: t.id,
        storeCode: t.storeCode,
        name: t.name,
        phone: t.phone,
        upiVpa: t.upiVpa || '',
        planTier: t.planTier,
        waUsedCurrent: t.waUsedCurrent,
        waQuotaMonthly: t.waQuotaMonthly,
        status: t.status,
        ordersCount: t._count.orders,
        customersCount: t._count.customers,
        lastOrderAt,
        isChurnRisk,
      };
    });
  }

  @Post('tenants')
  async onboardTenant(
    @Body()
    body: {
      storeCode?: string;
      name: string;
      phone: string;
      upiVpa?: string;
      planTier?: string;
      ownerName: string;
      ownerPassword?: string;
    },
  ) {
    if (!body.name || !body.phone || !body.ownerName) {
      throw new BadRequestException('Store name, owner name, and mobile number are required.');
    }

    const existingUser = await this.prisma.user.findFirst({ where: { phone: body.phone } });
    if (existingUser) {
      throw new BadRequestException('A user with this mobile number already exists.');
    }

    const count = await this.prisma.tenant.count();
    const storeCode = (body.storeCode || `ST${String(count + 1).padStart(2, '0')}`).toUpperCase();
    const defaultPassword =
      body.ownerPassword?.trim() || `VD@${randomBytes(3).toString('hex').toUpperCase()}`;
    const passwordHash = await bcrypt.hash(defaultPassword, 10);

    const tenant = await this.prisma.$transaction(async (tx) => {
      const created = await tx.tenant.create({
        data: {
          storeCode,
          name: body.name.trim(),
          phone: body.phone.trim(),
          upiVpa: body.upiVpa?.trim() || null,
          planTier: body.planTier || 'STARTER',
          waQuotaMonthly: body.planTier === 'PRO' ? 2000 : 800,
          status: 'ACTIVE',
        },
      });

      await tx.user.create({
        data: {
          tenantId: created.id,
          role: 'OWNER',
          name: body.ownerName.trim(),
          phone: body.phone.trim(),
          passwordHash,
        },
      });

      await tx.service.createMany({
        data: DEFAULT_INDIAN_CATALOG.map((s) => ({ ...s, tenantId: created.id })),
      });

      return created;
    });

    return {
      tenant: {
        ...tenant,
        upiVpa: tenant.upiVpa || '',
        ordersCount: 0,
        isChurnRisk: false,
      },
      credentials: {
        storeCode: tenant.storeCode,
        storeName: tenant.name,
        ownerName: body.ownerName.trim(),
        loginPhone: tenant.phone,
        defaultPassword,
      },
    };
  }

  @Patch('tenants/:id/subscription')
  async updateSubscription(
    @Param('id') id: string,
    @Body() body: { planTier?: string; waQuotaMonthly?: number; status?: string },
  ) {
    return this.prisma.tenant.update({
      where: { id },
      data: body,
    });
  }
}
