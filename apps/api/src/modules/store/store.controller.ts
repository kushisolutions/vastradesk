import {
  Controller,
  Get,
  Post,
  Patch,
  Body,
  Param,
  Query,
  Req,
  UseGuards,
  BadRequestException,
} from '@nestjs/common';
import * as bcrypt from 'bcryptjs';
import { PrismaService } from '../../common/prisma/prisma.service';
import { JwtAuthGuard } from '../../common/auth/jwt-auth.guard';
import { RolesGuard } from '../../common/auth/roles.guard';
import { Roles } from '../../common/auth/roles.decorator';

@Controller('api/v1/store')
@UseGuards(JwtAuthGuard, RolesGuard)
export class StoreController {
  constructor(private readonly prisma: PrismaService) {}

  @Get('services')
  @Roles('OWNER', 'STAFF')
  async listServices(@Req() req: any) {
    return this.prisma.service.findMany({
      where: { tenantId: req.user.tenantId },
      orderBy: [{ category: 'asc' }, { itemName: 'asc' }],
    });
  }

  @Post('services')
  @Roles('OWNER')
  async createService(
    @Req() req: any,
    @Body() body: { category: string; itemName: string; serviceType: string; basePrice: number },
  ) {
    return this.prisma.service.create({
      data: {
        category: body.category,
        itemName: body.itemName,
        serviceType: body.serviceType,
        basePrice: Number(body.basePrice),
        tenantId: req.user.tenantId,
      },
    });
  }

  @Patch('services/:id')
  @Roles('OWNER')
  async updateService(
    @Req() req: any,
    @Param('id') id: string,
    @Body() body: { basePrice?: number; isActive?: boolean },
  ) {
    return this.prisma.service.update({
      where: { id, tenantId: req.user.tenantId },
      data: body,
    });
  }

  @Get('staff')
  @Roles('OWNER')
  async listStaff(@Req() req: any) {
    return this.prisma.user.findMany({
      where: { tenantId: req.user.tenantId },
      select: { id: true, name: true, phone: true, role: true, isActive: true, createdAt: true },
      orderBy: { createdAt: 'asc' },
    });
  }

  @Post('staff')
  @Roles('OWNER')
  async createStaff(
    @Req() req: any,
    @Body() body: { name: string; phone: string; password: string },
  ) {
    if (!body.name || !body.phone || !body.password) {
      throw new BadRequestException('Name, phone, and password are required');
    }
    const passwordHash = await bcrypt.hash(body.password, 10);
    return this.prisma.user.create({
      data: {
        tenantId: req.user.tenantId,
        role: 'STAFF',
        name: body.name,
        phone: body.phone,
        passwordHash,
      },
      select: { id: true, name: true, phone: true, role: true, isActive: true, createdAt: true },
    });
  }

  @Patch('staff/:id')
  @Roles('OWNER')
  async toggleStaff(
    @Req() req: any,
    @Param('id') id: string,
    @Body() body: { isActive: boolean },
  ) {
    return this.prisma.user.update({
      where: { id, tenantId: req.user.tenantId },
      data: { isActive: body.isActive },
      select: { id: true, name: true, phone: true, role: true, isActive: true },
    });
  }

  @Get('reports')
  @Roles('OWNER')
  async getReport(
    @Req() req: any,
    @Query('range') range = 'today',
    @Query('from') fromParam?: string,
    @Query('to') toParam?: string,
  ) {
    const tenantId = req.user.tenantId;
    const now = new Date();
    let startDate = new Date(now);
    let endDate = new Date(now);
    endDate.setHours(23, 59, 59, 999);

    switch (range) {
      case 'weekly':
        startDate.setDate(now.getDate() - 6);
        startDate.setHours(0, 0, 0, 0);
        break;
      case 'monthly':
        startDate = new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0, 0);
        break;
      case 'quarterly': {
        const qStartMonth = Math.floor(now.getMonth() / 3) * 3;
        startDate = new Date(now.getFullYear(), qStartMonth, 1, 0, 0, 0, 0);
        break;
      }
      case 'yearly':
        startDate = new Date(now.getFullYear(), 0, 1, 0, 0, 0, 0);
        break;
      case 'custom':
        if (fromParam) {
          startDate = new Date(fromParam);
          startDate.setHours(0, 0, 0, 0);
        } else {
          startDate.setHours(0, 0, 0, 0);
        }
        if (toParam) {
          endDate = new Date(toParam);
          endDate.setHours(23, 59, 59, 999);
        }
        break;
      default:
        startDate.setHours(0, 0, 0, 0);
        break;
    }

    const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);

    const [rangeOrders, allActiveOrders, unclaimedOrders] = await Promise.all([
      this.prisma.order.findMany({
        where: {
          tenantId,
          createdAt: { gte: startDate, lte: endDate },
        },
      }),
      this.prisma.order.findMany({
        where: { tenantId, status: { notIn: ['DELIVERED', 'CANCELLED'] } },
      }),
      this.prisma.order.findMany({
        where: { tenantId, status: 'READY', updatedAt: { lte: thirtyDaysAgo } },
        include: { customer: true },
        orderBy: { updatedAt: 'asc' },
      }),
    ]);

    const validOrders = rangeOrders.filter((o) => o.status !== 'CANCELLED');
    const totalSalesBilled = validOrders.reduce((s, o) => s + Number(o.totalAmount), 0);
    const cashCollected = validOrders
      .filter((o) => o.paymentMode === 'CASH')
      .reduce((s, o) => s + Number(o.paidAmount), 0);
    const upiCollected = validOrders
      .filter((o) => o.paymentMode === 'UPI')
      .reduce((s, o) => s + Number(o.paidAmount), 0);

    const statusBreakdown = {
      RECEIVED: rangeOrders.filter((o) => o.status === 'RECEIVED').length,
      IN_PROCESS: rangeOrders.filter((o) => o.status === 'IN_PROCESS').length,
      READY: rangeOrders.filter((o) => o.status === 'READY').length,
      DELIVERED: rangeOrders.filter((o) => o.status === 'DELIVERED').length,
      CANCELLED: rangeOrders.filter((o) => o.status === 'CANCELLED').length,
    };

    const pendingDuesTotal = allActiveOrders.reduce(
      (sum, o) => sum + Math.max(0, Number(o.totalAmount) - Number(o.paidAmount)),
      0,
    );

    return {
      range,
      from: startDate.toISOString().split('T')[0],
      to: endDate.toISOString().split('T')[0],
      ordersCount: validOrders.length,
      deliveredCount: statusBreakdown.DELIVERED,
      totalSalesBilled,
      cashCollected,
      upiCollected,
      totalCollected: cashCollected + upiCollected,
      activeOrdersCount: allActiveOrders.length,
      pendingDuesTotal,
      statusBreakdown,
      unclaimedOver30Days: unclaimedOrders.map((o) => ({
        id: o.id,
        orderNumber: o.orderNumber,
        rackLocation: o.rackLocation,
        customerName: o.customer.name,
        customerPhone: o.customer.phone,
        totalAmount: Number(o.totalAmount),
        readySince: o.updatedAt.toISOString().split('T')[0],
      })),
    };
  }

  @Get('settings')
  @Roles('OWNER')
  async getSettings(@Req() req: any) {
    return this.prisma.tenant.findUnique({
      where: { id: req.user.tenantId },
      select: {
        id: true,
        storeCode: true,
        name: true,
        phone: true,
        upiVpa: true,
        gstin: true,
        planTier: true,
        waUsedCurrent: true,
        waQuotaMonthly: true,
      },
    });
  }

  @Patch('settings')
  @Roles('OWNER')
  async updateSettings(
    @Req() req: any,
    @Body() body: { name?: string; phone?: string; upiVpa?: string; gstin?: string },
  ) {
    return this.prisma.tenant.update({
      where: { id: req.user.tenantId },
      data: body,
      select: { id: true, storeCode: true, name: true, phone: true, upiVpa: true, gstin: true },
    });
  }
}
