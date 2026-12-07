import { Controller, Get, Param, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../common/prisma/prisma.service';

@Controller('api/v1/public')
export class PublicController {
  constructor(private readonly prisma: PrismaService) {}

  @Get('track/:token')
  async trackOrder(@Param('token') token: string) {
    const order = await this.prisma.order.findUnique({
      where: { publicToken: token },
      include: {
        tenant: { select: { name: true, phone: true, upiVpa: true } },
        customer: { select: { name: true, phone: true } },
        items: { include: { service: { select: { itemName: true, serviceType: true } } } },
      },
    });

    if (!order) throw new NotFoundException('Order not found');

    const dueAmount = Math.max(0, Number(order.totalAmount) - Number(order.paidAmount));
    const upiLink =
      order.tenant.upiVpa && dueAmount > 0
        ? `upi://pay?pa=${encodeURIComponent(order.tenant.upiVpa)}&pn=${encodeURIComponent(order.tenant.name)}&am=${dueAmount}&tn=${encodeURIComponent(order.orderNumber)}&cu=INR`
        : null;

    return { ...order, dueAmount, upiLink };
  }
}
