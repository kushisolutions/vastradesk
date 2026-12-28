import { Inject, Injectable, Optional, BadRequestException, Logger } from '@nestjs/common';
import { ClientProxy } from '@nestjs/microservices';
import { firstValueFrom, timeout } from 'rxjs';
import { randomBytes } from 'crypto';
import { PrismaService } from '../../common/prisma/prisma.service';
import { EVENT_BUS, IEventBus } from '../../common/events/event-bus.interface';
import { OrderWaEvent } from '../notifications/whatsapp.worker';
import { WhatsAppOrderJobPayload } from '../notifications/whatsapp.consumer';

export interface CreateOrderDto {
  customerPhone: string;
  customerName: string;
  expectedDeliveryAt: string;
  idempotencyKey?: string;
  advancePaid?: number;
  advanceMode?: 'CASH' | 'UPI';
  expressDelivery?: boolean;
  expressFee?: number;
  items: {
    serviceId: string;
    quantity: number;
    unitPrice?: number;
    damagePhotoUrl?: string;
    itemNotes?: string;
  }[];
}

const ORDER_WITH_RELATIONS_SELECT = {
  id: true,
  tenantId: true,
  customerId: true,
  orderNumber: true,
  publicToken: true,
  status: true,
  rackLocation: true,
  expressFee: true,
  gstAmount: true,
  totalAmount: true,
  paidAmount: true,
  paymentStatus: true,
  paymentMode: true,
  expectedDeliveryAt: true,
  deliveredAt: true,
  createdAt: true,
  customer: {
    select: {
      id: true,
      name: true,
      phone: true,
    },
  },
  items: {
    select: {
      id: true,
      serviceId: true,
      quantity: true,
      unitPrice: true,
      tagCode: true,
      damagePhotoUrl: true,
      itemNotes: true,
      service: {
        select: {
          id: true,
          itemName: true,
          serviceType: true,
          category: true,
          basePrice: true,
        },
      },
    },
  },
} as const;

@Injectable()
export class OrdersService {
  private readonly logger = new Logger(OrdersService.name);

  constructor(
    private readonly prisma: PrismaService,
    @Inject(EVENT_BUS) private readonly eventBus: IEventBus,
    @Optional()
    @Inject('WHATSAPP_QUEUE')
    private readonly waQueue?: ClientProxy,
  ) {}

  private async dispatchOrderWhatsApp(
    tenantId: string,
    orderId: string,
    event: OrderWaEvent,
    fallbackEventPayload: Record<string, unknown>,
  ): Promise<void> {
    if (this.waQueue) {
      const payload: WhatsAppOrderJobPayload = {
        tenantId,
        orderId,
        event,
        allowDuplicate: false,
      };
      try {
        await firstValueFrom(
          this.waQueue.emit('whatsapp.send_order_notification', payload).pipe(timeout(3000)),
        );
        return;
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : String(err);
        this.logger.warn(
          `WHATSAPP_QUEUE emit failed for ${event} (${orderId}), falling back to eventBus: ${message}`,
        );
      }
    }

    await this.eventBus.publish(event, fallbackEventPayload);
  }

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
      select: ORDER_WITH_RELATIONS_SELECT,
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
      select: {
        id: true,
        name: true,
        phone: true,
      },
      take: 10,
    });
  }

  async createOrder(tenantId: string, dto: CreateOrderDto) {
    if (dto.idempotencyKey) {
      const existing = await this.prisma.order.findUnique({
        where: { idempotencyKey: dto.idempotencyKey },
        select: ORDER_WITH_RELATIONS_SELECT,
      });
      if (existing) return existing;
    }

    const serviceIds = Array.from(
      new Set((dto.items || []).map((i) => i.serviceId).filter(Boolean)),
    );

    const [legacyServices, storeRates] = await Promise.all([
      this.prisma.service.findMany({
        where: { tenantId, id: { in: serviceIds }, isActive: true },
      }),
      this.prisma.storeServiceRate.findMany({
        where: { tenantId, id: { in: serviceIds } },
        select: {
          id: true,
          basePrice: true,
          category: { select: { name: true } },
          garmentType: { select: { name: true } },
          service: { select: { name: true } },
        },
      }),
    ]);

    const legacyMap = new Map(legacyServices.map((s) => [s.id, s]));
    const rateMap = new Map(storeRates.map((r) => [r.id, r]));

    for (const id of serviceIds) {
      if (!legacyMap.has(id) && !rateMap.has(id)) {
        throw new BadRequestException('One or more selected services are invalid.');
      }
    }

    // Resolve/create any legacy Service mappings BEFORE opening the interactive transaction
    const resolvedServiceIds = new Map<string, { id: string; price: number }>();
    for (const reqId of serviceIds) {
      const leg = legacyMap.get(reqId);
      if (leg) {
        resolvedServiceIds.set(reqId, { id: leg.id, price: Number(leg.basePrice) });
        continue;
      }
      const rateRow = rateMap.get(reqId)!;
      const garmentName = rateRow.garmentType?.name || 'Garment';
      const serviceName = rateRow.service?.name || 'Dry Clean';
      const categoryName = rateRow.category?.name || 'General';
      const ratePrice = Number(rateRow.basePrice ?? 0);

      let svc = await this.prisma.service.findFirst({
        where: { tenantId, itemName: garmentName, serviceType: serviceName },
      });
      if (!svc) {
        svc = await this.prisma.service.create({
          data: {
            tenantId,
            itemName: garmentName,
            serviceType: serviceName,
            category: categoryName,
            basePrice: ratePrice,
            isActive: true,
          },
        });
      }
      resolvedServiceIds.set(reqId, { id: svc.id, price: ratePrice });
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
        const resolved = resolvedServiceIds.get(item.serviceId)!;
        const unitPrice =
          item.unitPrice !== undefined && !Number.isNaN(Number(item.unitPrice))
            ? Math.max(0, Number(item.unitPrice))
            : resolved.price;
        pieceIndex += item.quantity;
        return {
          tenantId,
          serviceId: resolved.id,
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
        select: ORDER_WITH_RELATIONS_SELECT,
      });

      return { order: created, storeName: tenant.name };
    });

    await this.dispatchOrderWhatsApp(tenantId, order.id, 'ORDER_CREATED', {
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
      select: {
        ...ORDER_WITH_RELATIONS_SELECT,
        tenant: { select: { name: true } },
      },
    });

    const dueAmount = Math.max(0, Number(order.totalAmount) - Number(order.paidAmount));

    await this.dispatchOrderWhatsApp(tenantId, order.id, 'ORDER_READY', {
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
    const existing = await this.prisma.order.findFirst({
      where: { id: orderId, tenantId },
      select: { id: true, totalAmount: true, paidAmount: true, status: true, deliveredAt: true },
    });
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
      select: {
        ...ORDER_WITH_RELATIONS_SELECT,
        tenant: { select: { name: true } },
      },
    });

    if (deliverNow) {
      await this.dispatchOrderWhatsApp(tenantId, updated.id, 'ORDER_DELIVERED', {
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
      select: ORDER_WITH_RELATIONS_SELECT,
    });
  }
}