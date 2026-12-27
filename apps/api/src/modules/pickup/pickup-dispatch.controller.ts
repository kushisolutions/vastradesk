import {
  BadRequestException,
  Body,
  Controller,
  Get,
  NotFoundException,
  Param,
  Patch,
  Post,
  Query,
  Req,
  UnauthorizedException,
} from '@nestjs/common';
import {
  DeliveryTaskStatus,
  DeliveryTaskType,
  OrderStatus,
  PaymentStatus,
  PickupInquiryStatus,
  Prisma,
} from '@prisma/client';
import { randomUUID } from 'crypto';
import { PrismaService } from '../../common/prisma/prisma.service';
import { verifyRequestSession } from '../../common/auth/session.util';
import { runtimeCache } from '../../common/cache/runtime-cache';

@Controller('api/v1/dispatch')
export class PickupDispatchController {
  constructor(private readonly prisma: PrismaService) {}

  private getSessionUser(req: any): { userId: string; tenantId: string; role: string } {
    const authHeader = req?.headers?.authorization;
    const claims: any = verifyRequestSession(req, authHeader);
    if (!claims?.tenantId) {
      throw new UnauthorizedException('Store session required.');
    }
    return {
      userId: String(claims.sub || claims.userId || ''),
      tenantId: String(claims.tenantId),
      role: String(claims.role || 'STAFF'),
    };
  }

  @Get('inquiries')
  async listInquiries(
    @Req() req: any,
    @Query('status') status?: PickupInquiryStatus,
  ) {
    const { tenantId } = this.getSessionUser(req);
    const cacheKey = `dispatch:${tenantId}:inquiries:${status || 'ALL'}`;
    return runtimeCache.getOrLoad(cacheKey, 15_000, () =>
      this.prisma.pickupInquiry.findMany({
        where: {
          tenantId,
          ...(status ? { status } : {}),
        },
        include: {
          order: {
            select: {
              id: true,
              orderNumber: true,
              publicToken: true,
              status: true,
              totalAmount: true,
              paidAmount: true,
              paymentStatus: true,
            },
          },
        },
        orderBy: { createdAt: 'desc' },
      }),
    );
  }

  @Post('inquiries/:id/approve')
  async approveInquiry(
    @Req() req: any,
    @Param('id') id: string,
    @Body() body: { riderId?: string; turnaroundDays?: number },
  ) {
    const { tenantId } = this.getSessionUser(req);
    const turnaroundDays =
      typeof body?.turnaroundDays === 'number' && body.turnaroundDays > 0
        ? Math.min(body.turnaroundDays, 30)
        : 2;

    return this.prisma.$transaction(async (tx) => {
      const inquiry = await tx.pickupInquiry.findFirst({
        where: { id, tenantId },
      });

      if (!inquiry) {
        throw new NotFoundException('Pickup request not found.');
      }
      if (inquiry.status !== PickupInquiryStatus.PENDING) {
        throw new BadRequestException(
          `Request is already ${inquiry.status}.`,
        );
      }

      let customer = await tx.customer.findFirst({
        where: { tenantId, phone: inquiry.customerPhone },
      });

      if (!customer) {
        customer = await tx.customer.create({
          data: {
            tenantId,
            name: inquiry.customerName,
            phone: inquiry.customerPhone,
            address: inquiry.addressLine,
          },
        });
      } else if (!customer.address) {
        customer = await tx.customer.update({
          where: { id: customer.id },
          data: { address: inquiry.addressLine },
        });
      }

      const tenant = await tx.tenant.update({
        where: { id: tenantId },
        data: { lastOrderSeq: { increment: 1 } },
        select: { lastOrderSeq: true },
      });

      const orderNumber = `PK-${String(tenant.lastOrderSeq).padStart(5, '0')}`;
      const expectedDeliveryAt = new Date(
        inquiry.preferredDate.getTime() + turnaroundDays * 24 * 60 * 60 * 1000,
      );

      const order = await tx.order.create({
        data: {
          tenantId,
          customerId: customer.id,
          orderNumber,
          publicToken: randomUUID().replace(/-/g, '').slice(0, 16),
          status: OrderStatus.RECEIVED,
          paymentStatus: PaymentStatus.UNPAID,
          totalAmount: new Prisma.Decimal(0),
          paidAmount: new Prisma.Decimal(0),
          notes: inquiry.notes || `Doorstep pickup (${inquiry.slotWindow})`,
          expectedDeliveryAt,
        },
      });

      const task = await tx.deliveryTask.create({
        data: {
          tenantId,
          orderId: order.id,
          type: DeliveryTaskType.PICKUP,
          status: body?.riderId
            ? DeliveryTaskStatus.ASSIGNED
            : DeliveryTaskStatus.PENDING,
          riderId: body?.riderId || null,
          addressLine: inquiry.addressLine,
          pincode: inquiry.pincode,
          slotDate: inquiry.preferredDate,
          slotWindow: inquiry.slotWindow,
          notes: inquiry.landmark ? `Landmark: ${inquiry.landmark}` : null,
        },
      });

      const updatedInquiry = await tx.pickupInquiry.update({
        where: { id: inquiry.id },
        data: {
          status: PickupInquiryStatus.APPROVED,
          orderId: order.id,
        },
      });

      return { inquiry: updatedInquiry, order, task };
    }).then((result) => {
      runtimeCache.invalidatePrefix(`dispatch:${tenantId}:`);
      runtimeCache.invalidateOrders(tenantId);
      return result;
    });
  }

  @Patch('inquiries/:id/reject')
  async rejectInquiry(
    @Req() req: any,
    @Param('id') id: string,
    @Body() body: { reason?: string },
  ) {
    const { tenantId } = this.getSessionUser(req);
    const inquiry = await this.prisma.pickupInquiry.findFirst({
      where: { id, tenantId },
    });

    if (!inquiry) {
      throw new NotFoundException('Pickup request not found.');
    }
    if (inquiry.status !== PickupInquiryStatus.PENDING) {
      throw new BadRequestException(
        `Request is already ${inquiry.status}.`,
      );
    }

    const updated = await this.prisma.pickupInquiry.update({
      where: { id: inquiry.id },
      data: {
        status: PickupInquiryStatus.REJECTED,
        rejectionReason: body?.reason?.trim() || 'Slot unavailable',
      },
    });
    runtimeCache.invalidatePrefix(`dispatch:${tenantId}:`);
    return updated;
  }

  @Get('tasks')
  async listTasks(
    @Req() req: any,
    @Query('status') status?: DeliveryTaskStatus,
    @Query('riderId') riderId?: string,
  ) {
    const { tenantId } = this.getSessionUser(req);
    const cacheKey = `dispatch:${tenantId}:tasks:${status || 'ALL'}:${riderId || 'ALL'}`;
    return runtimeCache.getOrLoad(cacheKey, 15_000, () =>
      this.prisma.deliveryTask.findMany({
        where: {
          tenantId,
          ...(status ? { status } : {}),
          ...(riderId ? { riderId } : {}),
        },
        include: {
          order: {
            select: {
              id: true,
              orderNumber: true,
              publicToken: true,
              status: true,
              totalAmount: true,
              paidAmount: true,
              paymentStatus: true,
              customer: {
                select: { name: true, phone: true, address: true },
              },
            },
          },
        },
        orderBy: [{ slotDate: 'asc' }, { createdAt: 'desc' }],
      }),
    );
  }

  @Post('tasks/drop')
  async scheduleDropTask(
    @Req() req: any,
    @Body()
    body: {
      orderId?: string;
      addressLine?: string;
      pincode?: string;
      slotDate?: string;
      slotWindow?: string;
      riderId?: string;
      notes?: string;
    },
  ) {
    const { tenantId } = this.getSessionUser(req);
    const orderId = String(body?.orderId || '').trim();
    if (!orderId) {
      throw new BadRequestException('orderId is required to schedule a drop.');
    }

    const order = await this.prisma.order.findFirst({
      where: { id: orderId, tenantId },
      include: {
        customer: { select: { name: true, phone: true, address: true } },
        deliveryTasks: { orderBy: { createdAt: 'desc' } },
      },
    });
    if (!order) {
      throw new NotFoundException('Order not found.');
    }
    if (
      order.status === OrderStatus.DELIVERED ||
      order.status === OrderStatus.CANCELLED
    ) {
      throw new BadRequestException(
        `Cannot schedule drop for an order that is already ${order.status}.`,
      );
    }

    const existingDrop = order.deliveryTasks.find(
      (t) =>
        t.type === DeliveryTaskType.DROP &&
        t.status !== DeliveryTaskStatus.COMPLETED &&
        t.status !== DeliveryTaskStatus.FAILED,
    );
    if (existingDrop) {
      throw new BadRequestException(
        'A doorstep drop task is already scheduled for this order.',
      );
    }

    const latestPickup = order.deliveryTasks.find(
      (t) => t.type === DeliveryTaskType.PICKUP,
    );
    const addressLine =
      String(body?.addressLine || '').trim() ||
      latestPickup?.addressLine ||
      order.customer.address ||
      '';
    if (!addressLine) {
      throw new BadRequestException(
        'Customer delivery address is required to schedule a drop.',
      );
    }

    const rawPin =
      String(body?.pincode || '').replace(/\D/g, '').slice(0, 6) ||
      latestPickup?.pincode ||
      '';
    const pincode = /^\d{6}$/.test(rawPin) ? rawPin : '000000';

    const parsedDate = body?.slotDate ? new Date(body.slotDate) : new Date();
    const slotDate = Number.isNaN(parsedDate.getTime()) ? new Date() : parsedDate;
    const rawSlot = String(body?.slotWindow || 'EVENING').trim().toUpperCase();
    const slotWindow = ['MORNING', 'AFTERNOON', 'EVENING'].includes(rawSlot)
      ? rawSlot
      : 'EVENING';

    const created = await this.prisma.deliveryTask.create({
      data: {
        tenantId,
        orderId: order.id,
        type: DeliveryTaskType.DROP,
        status: body?.riderId
          ? DeliveryTaskStatus.ASSIGNED
          : DeliveryTaskStatus.PENDING,
        riderId: body?.riderId || null,
        addressLine,
        pincode,
        slotDate,
        slotWindow,
        notes: body?.notes?.trim() || null,
      },
      include: {
        order: {
          select: {
            id: true,
            orderNumber: true,
            publicToken: true,
            status: true,
            totalAmount: true,
            paidAmount: true,
            paymentStatus: true,
            customer: {
              select: { name: true, phone: true, address: true },
            },
          },
        },
      },
    });
    runtimeCache.invalidatePrefix(`dispatch:${tenantId}:`);
    return created;
  }

  @Patch('tasks/:id/deliver')
  async completeDelivery(
    @Req() req: any,
    @Param('id') id: string,
    @Body() body: { mode?: 'UPI' | 'CASH'; proofPhotoKey?: string },
  ) {
    const { tenantId } = this.getSessionUser(req);

    return this.prisma.$transaction(async (tx) => {
      const task = await tx.deliveryTask.findFirst({
        where: { id, tenantId },
        include: { order: true },
      });

      if (!task) {
        throw new NotFoundException('Delivery task not found.');
      }

      const isDrop = task.type === DeliveryTaskType.DROP;
      if (isDrop && !body?.mode) {
        throw new BadRequestException(
          'Payment mode (UPI or CASH) is required to complete a drop task.',
        );
      }

      const updatedTask = await tx.deliveryTask.update({
        where: { id: task.id },
        data: {
          status: DeliveryTaskStatus.COMPLETED,
          proofPhotoKey: body?.proofPhotoKey || task.proofPhotoKey,
          collectedMode: isDrop ? body.mode : null,
          collectedAt: isDrop ? new Date() : null,
        },
      });

      if (isDrop) {
        await tx.order.update({
          where: { id: task.orderId },
          data: {
            status: OrderStatus.DELIVERED,
            deliveredAt: new Date(),
            paymentStatus: PaymentStatus.PAID,
            paidAmount: task.order.totalAmount,
            paymentMode: body.mode,
          },
        });
      }

      return updatedTask;
    }).then((result) => {
      runtimeCache.invalidatePrefix(`dispatch:${tenantId}:`);
      runtimeCache.invalidateOrders(tenantId);
      return result;
    });
  }
}