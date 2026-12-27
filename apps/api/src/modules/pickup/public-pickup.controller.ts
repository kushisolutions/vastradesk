import {
  Body,
  Controller,
  Get,
  NotFoundException,
  Param,
  Post,
  Query,
} from '@nestjs/common';
import { PrismaService } from '../../common/prisma/prisma.service';
import { runtimeCache } from '../../common/cache/runtime-cache';
import { CreatePickupInquiryDto } from './dto/create-pickup-inquiry.dto';

@Controller('api/v1/public/pickup')
export class PublicPickupController {
  constructor(private readonly prisma: PrismaService) {}

  @Get('stores')
  async findStoresByPincode(@Query('pincode') pincode: string) {
    const cleanPin = (pincode || '').trim();
    if (!/^\d{6}$/.test(cleanPin)) {
      return [];
    }

    return runtimeCache.getOrLoad(
      `public:stores:pickup:pin:${cleanPin}`,
      60_000,
      () =>
        this.prisma.tenant.findMany({
          where: {
            status: { in: ['ACTIVE', 'TRIAL'] },
            pickupEnabled: true,
            servicePincodes: { has: cleanPin },
          },
          select: {
            id: true,
            name: true,
            storeCode: true,
            address: true,
            phone: true,
            upiVpa: true,
            servicePincodes: true,
          },
        }),
    );
  }

  @Get('status')
  async checkStatusByPhone(@Query('phone') phone: string) {
    const cleanPhone = (phone || '').replace(/\D/g, '').slice(-10);
    if (cleanPhone.length !== 10) {
      return [];
    }

    const inquiries = await this.prisma.pickupInquiry.findMany({
      where: { customerPhone: cleanPhone },
      orderBy: { createdAt: 'desc' },
      take: 10,
      select: {
        id: true,
        customerName: true,
        addressLine: true,
        pincode: true,
        preferredDate: true,
        slotWindow: true,
        status: true,
        rejectionReason: true,
        createdAt: true,
        tenant: {
          select: {
            name: true,
            storeCode: true,
            phone: true,
          },
        },
        order: {
          select: {
            id: true,
            orderNumber: true,
            publicToken: true,
            status: true,
            totalAmount: true,
            paidAmount: true,
            paymentStatus: true,
            deliveryTasks: {
              orderBy: { createdAt: 'asc' },
              select: {
                id: true,
                type: true,
                status: true,
                slotDate: true,
                slotWindow: true,
                collectedMode: true,
              },
            },
          },
        },
      },
    });

    return inquiries.map((inq) => ({
      ...inq,
      order: inq.order
        ? {
            ...inq.order,
            totalAmount: Number(inq.order.totalAmount || 0),
            paidAmount: Number(inq.order.paidAmount || 0),
          }
        : null,
    }));
  }

  @Get('store/:storeCode')
  async getStoreByCode(@Param('storeCode') storeCode: string) {
    const normalizedCode = (storeCode || '').trim().toUpperCase();
    const store = await runtimeCache.getOrLoad(
      `public:stores:pickup:code:${normalizedCode}`,
      60_000,
      () =>
        this.prisma.tenant.findFirst({
          where: {
            storeCode: normalizedCode,
            status: { in: ['ACTIVE', 'TRIAL'] },
            pickupEnabled: true,
          },
          select: {
            id: true,
            name: true,
            storeCode: true,
            address: true,
            phone: true,
            upiVpa: true,
            servicePincodes: true,
          },
        }),
    );

    if (!store) {
      throw new NotFoundException(
        'Store not found or doorstep pickup is currently disabled.',
      );
    }

    return store;
  }

  @Post('store/:storeCode/inquiries')
  async createInquiry(
    @Param('storeCode') storeCode: string,
    @Body() dto: CreatePickupInquiryDto,
  ) {
    const normalizedCode = (storeCode || '').trim().toUpperCase();
    const store = await this.prisma.tenant.findFirst({
      where: {
        storeCode: normalizedCode,
        status: { in: ['ACTIVE', 'TRIAL'] },
        pickupEnabled: true,
      },
      select: { id: true, name: true },
    });

    if (!store) {
      throw new NotFoundException(
        'Store not found or doorstep pickup is currently disabled.',
      );
    }

    const cleanPhone = dto.customerPhone.replace(/\D/g, '').slice(-10);
    const preferredDate = new Date(dto.preferredDate);

    const existingPending = await this.prisma.pickupInquiry.findFirst({
      where: {
        tenantId: store.id,
        customerPhone: cleanPhone,
        preferredDate,
        slotWindow: dto.slotWindow,
        status: 'PENDING',
      },
      select: {
        id: true,
        status: true,
        preferredDate: true,
        slotWindow: true,
      },
    });

    if (existingPending) {
      return {
        message: `You already have a pending pickup request with ${store.name} for this slot.`,
        inquiry: existingPending,
      };
    }

    const inquiry = await this.prisma.pickupInquiry.create({
      data: {
        tenantId: store.id,
        customerName: dto.customerName.trim(),
        customerPhone: cleanPhone,
        addressLine: dto.addressLine.trim(),
        landmark: dto.landmark?.trim() || null,
        pincode: dto.pincode.trim(),
        preferredDate,
        slotWindow: dto.slotWindow,
        notes: dto.notes?.trim() || null,
        status: 'PENDING',
      },
      select: {
        id: true,
        status: true,
        preferredDate: true,
        slotWindow: true,
      },
    });

    runtimeCache.invalidatePrefix(`dispatch:${store.id}:`);

    return {
      message: `Pickup request sent to ${store.name}. Confirmation will follow on WhatsApp.`,
      inquiry,
    };
  }
}