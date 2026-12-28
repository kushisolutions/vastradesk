import {
  BadRequestException,
  Body,
  Controller,
  Get,
  NotFoundException,
  Optional,
  Param,
  Patch,
  Post,
  Req,
} from '@nestjs/common';
import {
  DeliveryTaskStatus,
  DeliveryTaskType,
  OrderStatus,
  PaymentStatus,
} from '@prisma/client';
import { randomBytes } from 'crypto';
import { PrismaService } from '../../common/prisma/prisma.service';
import { verifyRiderStopToken } from '../../common/auth/rider-stop-token.util';
import { runtimeCache } from '../../common/cache/runtime-cache';
import { hasActiveProSubscription } from '../../common/billing/entitlements.util';
import { R2StorageService } from '../../common/storage/r2.service';
import { OrderWaEvent, WhatsAppWorker } from '../notifications/whatsapp.worker';
import {
  appendOrderProofPhoto,
  mergeOrderNotes,
  mergeTaskNotes,
  sanitizeProofPhotoUrl,
  savePickupProofPhoto,
} from './proof-photo.util';

const STOP_TASK_INCLUDE = {
  tenant: {
    select: {
      id: true,
      name: true,
      storeCode: true,
      phone: true,
      address: true,
      upiVpa: true,
      gstEnabled: true,
      gstRate: true,
      gstInclusive: true,
      planTier: true,
      subscriptionStatus: true,
      currentPeriodEnd: true,
      status: true,
    },
  },
  order: {
    select: {
      id: true,
      orderNumber: true,
      publicToken: true,
      feedbackToken: true,
      status: true,
      totalAmount: true,
      paidAmount: true,
      paymentStatus: true,
      paymentMode: true,
      notes: true,
      garmentPhotos: true,
      expectedDeliveryAt: true,
      customer: {
        select: { name: true, phone: true, address: true },
      },
      items: {
        select: {
          id: true,
          serviceId: true,
          pricingUnit: true,
          quantity: true,
          weightKg: true,
          unitPrice: true,
          tagCode: true,
          itemNotes: true,
          service: {
            select: {
              id: true,
              itemName: true,
              serviceType: true,
              category: true,
              pricingUnit: true,
            },
          },
        },
      },
    },
  },
} as const;

/**
 * Option B: Zero-login signed single-stop controller for ad-hoc / part-time delivery partners.
 * Every request is cryptographically scoped strictly to the single (taskId, tenantId, orderId) in the token.
 */
@Controller('api/v1/public/rider-stop')
export class PublicRiderStopController {
  constructor(
    private readonly prisma: PrismaService,
    @Optional() private readonly r2Storage?: R2StorageService,
  ) {}

  private fireWhatsApp(
    tenantId: string,
    orderId: string,
    event: OrderWaEvent,
    allowDuplicate = false,
  ): void {
    const worker = WhatsAppWorker.getInstance();
    if (!worker) return;
    void worker
      .sendOrderNotification(tenantId, orderId, event, { allowDuplicate })
      .catch(() => {});
  }

  @Get(':token')
  async getStop(@Param('token') token: string) {
    const claims = verifyRiderStopToken(token);
    const task = await this.prisma.deliveryTask.findFirst({
      where: {
        id: claims.taskId,
        tenantId: claims.tenantId,
        orderId: claims.orderId,
      },
      include: STOP_TASK_INCLUDE,
    });

    if (!task) {
      throw new NotFoundException('Delivery stop not found.');
    }

    return {
      task: {
        id: task.id,
        type: task.type,
        status: task.status,
        addressLine: task.addressLine,
        pincode: task.pincode,
        slotDate: task.slotDate,
        slotWindow: task.slotWindow,
        collectedMode: task.collectedMode,
        collectedAt: task.collectedAt,
        notes: task.notes,
        proofPhotoKey: task.proofPhotoKey,
      },
      store: {
        name: task.tenant.name,
        storeCode: task.tenant.storeCode,
        phone: task.tenant.phone,
        address: task.tenant.address,
        upiVpa: task.tenant.upiVpa,
      },
      order: {
        id: task.order.id,
        orderNumber: task.order.orderNumber,
        publicToken: task.order.publicToken,
        status: task.order.status,
        totalAmount: Number(task.order.totalAmount || 0),
        paidAmount: Number(task.order.paidAmount || 0),
        paymentStatus: task.order.paymentStatus,
        notes: task.order.notes,
        customer: task.order.customer,
        items: task.order.items.map((it) => ({
          ...it,
          unitPrice: Number(it.unitPrice || 0),
          weightKg: it.weightKg ? Number(it.weightKg) : null,
        })),
      },
      expiresAt: new Date(claims.exp * 1000).toISOString(),
    };
  }

  @Patch(':token/en-route')
  async markStopEnRoute(@Param('token') token: string) {
    const claims = verifyRiderStopToken(token);
    const task = await this.prisma.deliveryTask.findFirst({
      where: {
        id: claims.taskId,
        tenantId: claims.tenantId,
        orderId: claims.orderId,
      },
    });
    if (!task) {
      throw new NotFoundException('Delivery stop not found.');
    }
    if (
      task.status === DeliveryTaskStatus.COMPLETED ||
      task.status === DeliveryTaskStatus.FAILED
    ) {
      throw new BadRequestException(`Stop is already ${task.status}.`);
    }

    const updated = await this.prisma.deliveryTask.update({
      where: { id: task.id },
      data: { status: DeliveryTaskStatus.EN_ROUTE },
    });

    runtimeCache.invalidatePrefix(`dispatch:${claims.tenantId}:`);
    runtimeCache.invalidateOrders(claims.tenantId);

    const enRouteEvent: OrderWaEvent =
      task.type === DeliveryTaskType.DROP
        ? 'DROP_PARTNER_EN_ROUTE'
        : 'PICKUP_PARTNER_EN_ROUTE';
    this.fireWhatsApp(claims.tenantId, claims.orderId, enRouteEvent, true);

    return { ok: true, status: updated.status };
  }

  @Post(':token/proof-photo')
  async uploadStopProofPhoto(
    @Req() req: any,
    @Param('token') token: string,
    @Body() body: { dataUrl?: string; fileName?: string },
  ) {
    const claims = verifyRiderStopToken(token);
    const task = await this.prisma.deliveryTask.findFirst({
      where: {
        id: claims.taskId,
        tenantId: claims.tenantId,
        orderId: claims.orderId,
      },
    });
    if (!task) {
      throw new NotFoundException('Delivery stop not found.');
    }
    if (
      task.status === DeliveryTaskStatus.COMPLETED ||
      task.status === DeliveryTaskStatus.FAILED
    ) {
      throw new BadRequestException('Cannot upload proof for a completed stop.');
    }

    const uploaded = await savePickupProofPhoto({
      prisma: this.prisma,
      r2Storage: this.r2Storage,
      req,
      tenantId: claims.tenantId,
      dataUrl: body?.dataUrl,
      fileName: body?.fileName || `pickup-${task.id.slice(0, 8)}.jpg`,
    });

    await this.prisma.deliveryTask.update({
      where: { id: task.id },
      data: { proofPhotoKey: uploaded.url },
    });

    runtimeCache.invalidatePrefix(`dispatch:${claims.tenantId}:`);
    return uploaded;
  }

  @Patch(':token/deliver')
  async completeStop(
    @Param('token') token: string,
    @Body()
    body: {
      mode?: 'UPI' | 'CASH';
      notes?: string;
      proofPhotoKey?: string;
      proofPhotoUrl?: string;
    },
  ) {
    const claims = verifyRiderStopToken(token);

    const { isDrop } = await this.prisma.$transaction(async (tx) => {
      const task = await tx.deliveryTask.findFirst({
        where: {
          id: claims.taskId,
          tenantId: claims.tenantId,
          orderId: claims.orderId,
        },
        include: STOP_TASK_INCLUDE,
      });

      if (!task) {
        throw new NotFoundException('Delivery stop not found.');
      }
      if (
        task.status === DeliveryTaskStatus.COMPLETED ||
        task.status === DeliveryTaskStatus.FAILED
      ) {
        throw new BadRequestException('This stop has already been completed.');
      }
      if (task.status !== DeliveryTaskStatus.EN_ROUTE) {
        throw new BadRequestException(
          'Start the trip first before marking this stop completed.',
        );
      }

      const drop = task.type === DeliveryTaskType.DROP;
      if (drop && !body?.mode) {
        throw new BadRequestException(
          'Payment mode (UPI or CASH) is required to complete delivery.',
        );
      }

      const cleanNote = String(body?.notes || '').trim();
      const proofUrl =
        sanitizeProofPhotoUrl(body?.proofPhotoUrl || body?.proofPhotoKey) ||
        sanitizeProofPhotoUrl(task.proofPhotoKey);

      await tx.deliveryTask.update({
        where: { id: task.id },
        data: {
          status: DeliveryTaskStatus.COMPLETED,
          proofPhotoKey: proofUrl || task.proofPhotoKey,
          ...(cleanNote ? { notes: mergeTaskNotes(task.notes, cleanNote) } : {}),
          collectedMode: drop ? body.mode : null,
          collectedAt: drop ? new Date() : null,
        },
      });

      if (drop) {
        const feedbackToken =
          task.order.feedbackToken ||
          (hasActiveProSubscription(task.tenant)
            ? randomBytes(12).toString('hex')
            : null);
        await tx.order.update({
          where: { id: task.orderId },
          data: {
            status: OrderStatus.DELIVERED,
            deliveredAt: new Date(),
            paymentStatus: PaymentStatus.PAID,
            paidAmount: task.order.totalAmount,
            paymentMode: body.mode,
            ...(feedbackToken ? { feedbackToken } : {}),
          },
        });
      } else {
        const nextGarmentPhotos = appendOrderProofPhoto(
          (task.order as any).garmentPhotos,
          proofUrl,
          cleanNote,
        );
        await tx.order.update({
          where: { id: task.orderId },
          data: {
            ...(task.order.status === OrderStatus.RECEIVED
              ? { status: OrderStatus.IN_PROCESS }
              : {}),
            ...(cleanNote
              ? { notes: mergeOrderNotes(task.order.notes, cleanNote) }
              : {}),
            ...(nextGarmentPhotos ? { garmentPhotos: nextGarmentPhotos as any } : {}),
          } as any,
        });
      }

      return { isDrop: drop };
    });

    runtimeCache.invalidatePrefix(`dispatch:${claims.tenantId}:`);
    runtimeCache.invalidateOrders(claims.tenantId);

    if (isDrop) {
      this.fireWhatsApp(claims.tenantId, claims.orderId, 'DROP_COMPLETED');
      this.fireWhatsApp(claims.tenantId, claims.orderId, 'PAYMENT_SUCCESSFUL', true);
    } else {
      this.fireWhatsApp(claims.tenantId, claims.orderId, 'PICKUP_COLLECTED');
    }

    return { ok: true, completed: true };
  }
}
