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
        customer: true,
        tenant: true,
        items: {
          include: {
            service: true,
          },
        },
      },
    });

    if (!order) {
      throw new NotFoundException('Receipt not found or link has expired.');
    }

    return {
      order: {
        id: order.id,
        orderNumber: order.orderNumber,
        publicToken: order.publicToken,
        status: order.status,
        rackLocation: order.rackLocation,
        expressFee: Number((order as any).expressFee || 0),
        gstAmount: Number((order as any).gstAmount || 0),
        totalAmount: Number(order.totalAmount),
        paidAmount: Number(order.paidAmount),
        paymentStatus: order.paymentStatus,
        paymentMode: order.paymentMode,
        expectedDeliveryAt: order.expectedDeliveryAt,
        deliveredAt: order.deliveredAt,
        createdAt: order.createdAt,
      },
      customer: {
        name: order.customer.name,
        phone: order.customer.phone,
      },
      tenant: {
        name: order.tenant.name,
        storeCode: order.tenant.storeCode,
        upiId: (order.tenant as any).upiId || '',
        phone: (order.tenant as any).phone || '',
        address: (order.tenant as any).address || '',
      },
      items: order.items.map((item) => {
        const cleanName = item.service.itemName.replace(/^\[ARCHIVED\]\s*/, '');
        return {
          id: item.id,
          quantity: item.quantity,
          unitPrice: Number(item.unitPrice),
          lineTotal: Number(item.unitPrice) * item.quantity,
          tagCode: item.tagCode,
          itemNotes: item.itemNotes,
          damagePhotoUrl: item.damagePhotoUrl,
          service: {
            name: cleanName,
            itemName: cleanName,
            serviceType: item.service.serviceType,
            category: item.service.serviceType || item.service.category,
          },
        };
      }),
    };
  }
}