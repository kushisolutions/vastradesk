import { Inject, Injectable, BadRequestException } from '@nestjs/common';
import { randomBytes } from 'crypto';
import { PrismaService } from '../../common/prisma/prisma.service';
import { EVENT_BUS, IEventBus } from '../../common/events/event-bus.interface';

export interface CreateOrderDto {
  customerPhone: string;
  customerName: string;
  expectedDeliveryAt: string;
  idempotencyKey?: string;
  advancePaid?: number;
  advanceMode?: 'CASH' | 'UPI';
  items: {
    serviceId: string;
    quantity: number;
    damagePhotoUrl?: string;
    itemNotes?: string;
  }[];
}

@Injectable()
export class OrdersService {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(EVENT_BUS) private readonly eventBus: IEventBus,
  ) {}

  async listOrders(tenantId: string, query?: string, status?: string) {
    return this.prisma.order.findMany({
      where: {
        tenantId,
        ...(status && status !== 'ALL' ? { status: status as any } : {}),
        ...(query
          ? {
              OR: [
                { orderNumber: { contains: query, mode: 'insensitive' } },
                { customer: { phone: { contains: query } } },
                { customer: { name: { contains: query, mode: 'insensitive' } } },
              ],
            }
          : {}),
      },
      include: { customer: true, items: { include: { service: true } } },
      orderBy: { createdAt: 'desc' },
      take: 150,
    });
  }

  async searchCustomer(tenantId: string, phoneQuery: string) {
    return this.prisma.customer.findMany({
      where: {
        tenantId,
        OR: [
          { phone: { contains: phoneQuery } },
          { name: { contains: phoneQuery, mode: 'insensitive' } },
        ],
      },
      take: 10,
    });
  }

  async createOrder(tenantId: string, dto: CreateOrderDto) {
    if (dto.idempotencyKey) {
      const existing = await this.prisma.order.findUnique({
        where: { idempotencyKey: dto.idempotencyKey },
        include: { items: { include: { service: true } }, customer: true },
      });
      if (existing) return existing;
    }

    const serviceIds = dto.items.map((i) => i.serviceId);
    const services = await this.prisma.service.findMany({
      where: { tenantId, id: { in: serviceIds }, isActive: true },
    });
    const priceMap = new Map(services.map((s) => [s.id, Number(s.basePrice)]));

    if (priceMap.size !== new Set(serviceIds).size) {
      throw new BadRequestException('One or more selected services are invalid.');
    }

    const { order, storeName } = await this.prisma.$transaction(async (tx) => {
      const customer = await tx.customer.upsert({
        where: { tenantId_phone: { tenantId, phone: dto.customerPhone } },
        update: { name: dto.customerName },
        create: { tenantId, phone: dto.customerPhone, name: dto.customerName },
      });

      const tenant = await tx.tenant.update({
        where: { id: tenantId },
        data: { lastOrderSeq: { increment: 1 } },
        select: { storeCode: true, name: true, lastOrderSeq: true },
      });

      const orderNumber = `${tenant.storeCode}-${String(tenant.lastOrderSeq).padStart(4, '0')}`;
      const publicToken = randomBytes(12).toString('hex');

      const totalPieces = dto.items.reduce((sum, i) => sum + i.quantity, 0);
      let pieceIndex = 0;

      const orderItemsData = dto.items.map((item) => {
        const unitPrice = priceMap.get(item.serviceId)!;
        pieceIndex += item.quantity;
        return {
          tenantId,
          serviceId: item.serviceId,
          quantity: item.quantity,
          unitPrice,
          tagCode: `${pieceIndex}/${totalPieces}`,
          damagePhotoUrl: item.damagePhotoUrl,
          itemNotes: item.itemNotes,
        };
      });

      const totalAmount = orderItemsData.reduce((sum, i) => sum + i.unitPrice * i.quantity, 0);
      const advancePaid = Math.min(totalAmount, Math.max(0, Number(dto.advancePaid || 0)));
      const paymentStatus =
        advancePaid >= totalAmount ? 'PAID' : advancePaid > 0 ? 'PARTIAL' : 'UNPAID';

      const created = await tx.order.create({
        data: {
          tenantId,
          customerId: customer.id,
          orderNumber,
          publicToken,
          idempotencyKey: dto.idempotencyKey,
          totalAmount,
          paidAmount: advancePaid,
          paymentStatus,
          paymentMode: advancePaid > 0 ? dto.advanceMode || 'CASH' : null,
          expectedDeliveryAt: new Date(dto.expectedDeliveryAt),
          items: { create: orderItemsData },
        },
        include: { items: { include: { service: true } }, customer: true },
      });

      return { order: created, storeName: tenant.name };
    });

    await this.eventBus.publish('ORDER_CREATED', {
      tenantId,
      orderId: order.id,
      orderNumber: order.orderNumber,
      storeName,
      customerName: order.customer.name,
      customerPhone: order.customer.phone,
      amountLabel: `₹${Number(order.totalAmount)}`,
      publicToken: order.publicToken,
    });

    return order;
  }

  async markReady(tenantId: string, orderId: string, rackLocation: string) {
    const order = await this.prisma.order.update({
      where: { id: orderId, tenantId },
      data: { status: 'READY', rackLocation },
      include: { customer: true, tenant: true, items: { include: { service: true } } },
    });

    const dueAmount = Math.max(0, Number(order.totalAmount) - Number(order.paidAmount));

    await this.eventBus.publish('ORDER_READY', {
      tenantId,
      orderId: order.id,
      orderNumber: order.orderNumber,
      storeName: order.tenant.name,
      customerName: order.customer.name,
      customerPhone: order.customer.phone,
      amountLabel: dueAmount > 0 ? `₹${dueAmount}` : 'Paid',
      publicToken: order.publicToken,
    });

    return order;
  }

  async recordPaymentAndDeliver(
    tenantId: string,
    orderId: string,
    paymentMode: 'CASH' | 'UPI',
    amountPaidNow: number,
    deliverNow = true,
  ) {
    const existing = await this.prisma.order.findFirst({ where: { id: orderId, tenantId } });
    if (!existing) throw new BadRequestException('Order not found');

    const newPaid = Math.min(
      Number(existing.totalAmount),
      Number(existing.paidAmount) + Math.max(0, Number(amountPaidNow || 0)),
    );
    const paymentStatus =
      newPaid >= Number(existing.totalAmount) ? 'PAID' : newPaid > 0 ? 'PARTIAL' : 'UNPAID';

    const updated = await this.prisma.order.update({
      where: { id: orderId, tenantId },
      data: {
        status: deliverNow ? 'DELIVERED' : existing.status,
        deliveredAt: deliverNow ? new Date() : existing.deliveredAt,
        paidAmount: newPaid,
        paymentStatus,
        paymentMode,
      },
      include: { customer: true, tenant: true, items: { include: { service: true } } },
    });

    if (deliverNow) {
      await this.eventBus.publish('ORDER_DELIVERED', {
        tenantId,
        orderId: updated.id,
        orderNumber: updated.orderNumber,
        storeName: updated.tenant.name,
        customerName: updated.customer.name,
        customerPhone: updated.customer.phone,
        amountLabel: `₹${Number(updated.paidAmount)}`,
        publicToken: updated.publicToken,
      });
    }

    return updated;
  }

  async cancelOrder(tenantId: string, orderId: string) {
    return this.prisma.order.update({
      where: { id: orderId, tenantId },
      data: { status: 'CANCELLED' },
      include: { customer: true, items: { include: { service: true } } },
    });
  }
}