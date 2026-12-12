import {
  Controller,
  Get,
  Param,
  Res,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../../common/prisma/prisma.service';

@Controller('api/v1/public')
export class PublicController {
  constructor(private readonly prisma: PrismaService) {}

  @Get('media/:id')
  async getMedia(@Param('id') id: string, @Res() res: any) {
    const asset = await (this.prisma as any).mediaAsset.findUnique({
      where: { id },
    });
    if (!asset) {
      throw new NotFoundException('Photo not found.');
    }

    res.setHeader('Content-Type', asset.mimeType || 'image/jpeg');
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    res.send(Buffer.from(asset.data));
  }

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

    const garmentPhotos = Array.isArray((order as any).garmentPhotos)
      ? (order as any).garmentPhotos
      : [];

    return {
      order: {
        id: order.id,
        orderNumber: order.orderNumber,
        publicToken: order.publicToken,
        status: order.status,
        rackLocation: order.rackLocation,
        expressDelivery:
          Boolean((order as any).expressDelivery) ||
          Number((order as any).expressFee || 0) > 0,
        expressFee: Number((order as any).expressFee || 0),
        gstAmount: Number((order as any).gstAmount || 0),
        totalAmount: Number(order.totalAmount),
        paidAmount: Number(order.paidAmount),
        paymentStatus: order.paymentStatus,
        paymentMode: order.paymentMode,
        garmentPhotos,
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
        upiId: (order.tenant as any).upiVpa || (order.tenant as any).upiId || '',
        phone: (order.tenant as any).phone || '',
        address: (order.tenant as any).address || '',
        gstEnabled: Boolean((order.tenant as any).gstEnabled),
        gstin: (order.tenant as any).gstin || '',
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
