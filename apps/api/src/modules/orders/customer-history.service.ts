import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../common/prisma/prisma.service';

function normalizeIndianMobile(raw: string): string {
  const digits = (raw || '').replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('91')) return digits.slice(2);
  if (digits.length === 11 && digits.startsWith('0')) return digits.slice(1);
  return digits;
}

export type CustomerOrderFilter = 'ALL' | 'ACTIVE' | 'DUE' | 'DELIVERED';

@Injectable()
export class CustomerHistoryService {
  constructor(private readonly prisma: PrismaService) {}

  async lookupCustomerByPhone(tenantId: string, rawPhone: string) {
    const phone = normalizeIndianMobile(rawPhone);
    if (phone.length < 10) {
      return { found: false, customer: null, stats: null, recentOrders: [] };
    }

    const customer = await this.prisma.customer.findFirst({
      where: {
        tenantId,
        OR: [{ phone }, { phone: { endsWith: phone.slice(-10) } }],
      },
      select: { id: true, name: true, phone: true, notes: true, createdAt: true },
    });

    if (!customer) {
      return { found: false, customer: null, stats: null, recentOrders: [] };
    }

    const [orders, recentOrders] = await Promise.all([
      this.prisma.order.findMany({
        where: { tenantId, customerId: customer.id, status: { not: 'CANCELLED' } as any },
        select: {
          id: true,
          totalAmount: true,
          paidAmount: true,
          rackLocation: true,
          createdAt: true,
        },
      }),
      this.prisma.order.findMany({
        where: { tenantId, customerId: customer.id },
        orderBy: { createdAt: 'desc' },
        take: 4,
        select: {
          id: true,
          orderNumber: true,
          status: true,
          rackLocation: true,
          totalAmount: true,
          paidAmount: true,
          paymentStatus: true,
          createdAt: true,
        },
      }),
    ]);

    let lifetimeSpend = 0;
    let pendingBalance = 0;
    for (const o of orders) {
      const total = Number(o.totalAmount || 0);
      const paid = Number(o.paidAmount || 0);
      lifetimeSpend += total;
      pendingBalance += Math.max(0, total - paid);
    }

    const latest = recentOrders[0];

    return {
      found: true,
      customer,
      stats: {
        totalOrders: orders.length,
        lifetimeSpend: Math.round(lifetimeSpend),
        pendingBalance: Math.round(pendingBalance),
        lastOrderNumber: latest?.orderNumber ?? null,
        lastRackLocation: latest?.rackLocation ?? null,
        lastOrderAt: latest?.createdAt ?? null,
      },
      recentOrders,
    };
  }

  async getCustomerOrders(
    tenantId: string,
    customerId: string,
    options: { status?: string; limit?: number; cursor?: string },
  ) {
    const customer = await this.prisma.customer.findFirst({
      where: { id: customerId, tenantId },
      select: { id: true, name: true, phone: true, notes: true },
    });
    if (!customer) throw new NotFoundException('Customer not found.');

    const take = Math.min(50, Math.max(1, Number(options.limit) || 20));
    const filter = String(options.status || 'ALL').toUpperCase() as CustomerOrderFilter;

    const where: any = { tenantId, customerId };
    if (filter === 'ACTIVE') {
      where.status = { notIn: ['DELIVERED', 'CANCELLED'] };
    } else if (filter === 'DELIVERED') {
      where.status = 'DELIVERED';
    } else if (filter === 'DUE') {
      where.status = { not: 'CANCELLED' };
      where.paymentStatus = { in: ['UNPAID', 'PARTIAL'] };
    }

    const rows = await this.prisma.order.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      take: take + 1,
      ...(options.cursor ? { cursor: { id: options.cursor }, skip: 1 } : {}),
      select: {
        id: true,
        orderNumber: true,
        publicToken: true,
        status: true,
        rackLocation: true,
        expressDelivery: true,
        totalAmount: true,
        paidAmount: true,
        paymentStatus: true,
        paymentMode: true,
        expectedDeliveryAt: true,
        deliveredAt: true,
        createdAt: true,
        items: {
          select: {
            id: true,
            serviceId: true,
            tagCode: true,
            quantity: true,
            unitPrice: true,
            itemNotes: true,
            service: {
              select: { id: true, itemName: true, serviceType: true, category: true },
            },
          },
        },
      },
    });

    const hasMore = rows.length > take;
    const items = hasMore ? rows.slice(0, take) : rows;
    const nextCursor = hasMore ? items[items.length - 1]?.id ?? null : null;

    return { customer, items, hasMore, nextCursor };
  }
}