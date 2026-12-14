import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../../common/prisma/prisma.service';
import {
  assertActiveProSubscription,
  hasActiveProSubscription,
} from '../../common/billing/entitlements.util';

export interface SubmitFeedbackInput {
  overallRating?: number;
  serviceQuality?: number;
  deliveryExperience?: number;
  staffBehaviour?: number;
  cleanlinessFinishing?: number;
  comments?: string;
  customerName?: string;
}

export interface FeedbackQueryFilter {
  range?: string;
  from?: string;
  to?: string;
  rating?: string;
  orderId?: string;
  search?: string;
}

function parseStarRating(raw: unknown, label: string): number {
  const num = Number(raw);
  if (!Number.isInteger(num) || num < 1 || num > 5) {
    throw new BadRequestException(`${label} must be an integer between 1 and 5.`);
  }
  return num;
}

function toIstDateKey(value: Date | string): string {
  const d = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(d.getTime())) {
    return new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
  }
  return d.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
}

function escapeCsvCell(raw: unknown): string {
  let str = String(raw ?? '');
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  return `"${str.replace(/"/g, '""')}"`;
}

@Injectable()
export class FeedbackService {
  constructor(private readonly prisma: PrismaService) {}

  private get customerFeedbackDelegate(): any {
    return (this.prisma as any).customerFeedback;
  }

  private async loadAndVerifyProTenant(tenantId: string) {
    const tenant = await this.prisma.tenant.findUnique({ where: { id: tenantId } });
    assertActiveProSubscription(tenant);
    return tenant!;
  }

  async getPublicFeedbackContext(token: string) {
    const cleanToken = String(token || '').trim();
    if (!cleanToken) {
      throw new NotFoundException('Feedback link is invalid.');
    }

    const order = await this.prisma.order.findFirst({
      where: { feedbackToken: cleanToken } as any,
      include: {
        tenant: true,
        customer: { select: { id: true, name: true, phone: true } },
        items: { select: { quantity: true } },
        feedback: true,
      } as any,
    });

    if (!order) {
      throw new NotFoundException('Feedback link is invalid or not found.');
    }

    if (String(order.status || '').toUpperCase() !== 'DELIVERED') {
      throw new BadRequestException(
        'Feedback can only be submitted once your order is delivered.',
      );
    }

    if (!hasActiveProSubscription((order as any).tenant)) {
      throw new ForbiddenException(
        'Customer feedback is currently unavailable for this store.',
      );
    }

    const existing = (order as any).feedback;
    const totalPieces = ((order as any).items || []).reduce(
      (sum: number, i: any) => sum + Math.max(1, Number(i?.quantity || 1)),
      0,
    );

    return {
      shopName: (order as any).tenant?.name || 'Laundry Store',
      storeCode: (order as any).tenant?.storeCode || '',
      shopAddress: (order as any).tenant?.address || '',
      shopPhone: (order as any).tenant?.phone || '',
      orderNumber: order.orderNumber,
      orderPublicToken: order.publicToken || '',
      customerName: (order as any).customer?.name || 'Customer',
      deliveredAt: order.deliveredAt,
      totalPieces,
      totalItems: totalPieces,
      alreadySubmitted: Boolean(existing),
      submittedAt: existing?.submittedAt || null,
      existingFeedback: existing
        ? {
            overallRating: existing.overallRating,
            serviceQuality: existing.serviceQuality,
            deliveryExperience: existing.deliveryExperience,
            staffBehaviour: existing.staffBehaviour,
            cleanlinessFinishing: existing.cleanlinessFinishing,
            comments: existing.comments,
            writtenFeedback: existing.comments,
          }
        : null,
    };
  }

  async submitPublicFeedback(token: string, body: SubmitFeedbackInput) {
    const cleanToken = String(token || '').trim();
    if (!cleanToken) {
      throw new NotFoundException('Feedback link is invalid.');
    }

    const overallRating = parseStarRating(body?.overallRating, 'Overall Rating');
    const serviceQuality = parseStarRating(body?.serviceQuality, 'Service Quality');
    const deliveryExperience = parseStarRating(
      body?.deliveryExperience,
      'Delivery Experience',
    );
    const staffBehaviour = parseStarRating(body?.staffBehaviour, 'Staff Behaviour');
    const cleanlinessFinishing = parseStarRating(
      body?.cleanlinessFinishing,
      'Cleanliness and Finishing',
    );

    const rawComments = body?.comments ?? (body as any)?.writtenFeedback;
    const comments = rawComments
      ? String(rawComments).trim().slice(0, 1500) || null
      : null;

    const order = await this.prisma.order.findFirst({
      where: { feedbackToken: cleanToken } as any,
      include: {
        tenant: true,
        customer: { select: { id: true, name: true } },
        feedback: true,
      } as any,
    });

    if (!order) {
      throw new NotFoundException('Feedback link is invalid or not found.');
    }

    if (String(order.status || '').toUpperCase() !== 'DELIVERED') {
      throw new BadRequestException(
        'Feedback can only be submitted for delivered orders.',
      );
    }

    if (!hasActiveProSubscription((order as any).tenant)) {
      throw new ForbiddenException(
        'Customer feedback is currently unavailable for this store.',
      );
    }

    if ((order as any).feedback) {
      throw new ConflictException('Feedback has already been submitted for this order.');
    }

    const customerName =
      String(body?.customerName || '').trim().slice(0, 120) ||
      (order as any).customer?.name ||
      'Customer';

    try {
      const created = await this.customerFeedbackDelegate.create({
        data: {
          tenantId: order.tenantId,
          orderId: order.id,
          customerId: order.customerId,
          customerName,
          overallRating,
          serviceQuality,
          deliveryExperience,
          staffBehaviour,
          cleanlinessFinishing,
          comments,
          feedbackToken: cleanToken,
        },
      });

      return {
        submitted: true,
        message:
          'Thank you for your valuable feedback! Your response helps us improve our laundry service.',
        feedback: created,
      };
    } catch (err: any) {
      if (err?.code === 'P2002') {
        throw new ConflictException('Feedback has already been submitted for this order.');
      }
      throw err;
    }
  }

  private buildWhereClause(tenantId: string, filter: FeedbackQueryFilter) {
    const where: any = { tenantId };
    const range = String(filter?.range || '30d').trim().toLowerCase();
    const now = new Date();

    if (range === 'today') {
      const todayKey = toIstDateKey(now);
      where.submittedAt = {
        gte: new Date(`${todayKey}T00:00:00.000+05:30`),
        lte: new Date(`${todayKey}T23:59:59.999+05:30`),
      };
    } else if (range === '7d') {
      where.submittedAt = { gte: new Date(now.getTime() - 7 * 86400000) };
    } else if (range === '30d') {
      where.submittedAt = { gte: new Date(now.getTime() - 30 * 86400000) };
    } else if (range === 'custom' && (filter?.from || filter?.to)) {
      where.submittedAt = {
        ...(filter.from ? { gte: new Date(`${filter.from}T00:00:00.000+05:30`) } : {}),
        ...(filter.to ? { lte: new Date(`${filter.to}T23:59:59.999+05:30`) } : {}),
      };
    }

    const ratingNum = Number(filter?.rating);
    if (Number.isInteger(ratingNum) && ratingNum >= 1 && ratingNum <= 5) {
      where.overallRating = ratingNum;
    }

    const orderIdSearch = String(filter?.orderId || '').trim();
    if (orderIdSearch) {
      where.order = {
        orderNumber: { contains: orderIdSearch, mode: 'insensitive' },
      };
    }

    const q = String(filter?.search || '').trim();
    if (q) {
      where.OR = [
        { customerName: { contains: q, mode: 'insensitive' } },
        { comments: { contains: q, mode: 'insensitive' } },
        { order: { orderNumber: { contains: q, mode: 'insensitive' } } },
      ];
    }

    return where;
  }

  async getProFeedbackSummary(tenantId: string, filter: FeedbackQueryFilter) {
    await this.loadAndVerifyProTenant(tenantId);
    const where = this.buildWhereClause(tenantId, filter);

    const rows = await this.customerFeedbackDelegate.findMany({
      where,
      orderBy: { submittedAt: 'desc' },
      take: 500,
      include: {
        order: {
          select: {
            id: true,
            orderNumber: true,
            totalAmount: true,
            paymentStatus: true,
            deliveredAt: true,
            expectedDeliveryAt: true,
            customer: { select: { phone: true } },
            items: {
              select: {
                quantity: true,
                service: { select: { itemName: true, serviceType: true } },
              },
            },
          },
        },
      },
    });

    const starCounts: Record<1 | 2 | 3 | 4 | 5, number> = {
      5: 0,
      4: 0,
      3: 0,
      2: 0,
      1: 0,
    };

    let sumOverall = 0;
    let sumQuality = 0;
    let sumDelivery = 0;
    let sumStaff = 0;
    let sumClean = 0;

    const trendMap = new Map<string, { date: string; count: number; totalStars: number }>();

    for (const r of rows) {
      const ov = Math.min(5, Math.max(1, Number(r.overallRating || 5))) as 1 | 2 | 3 | 4 | 5;
      starCounts[ov] += 1;
      sumOverall += ov;
      sumQuality += Number(r.serviceQuality || ov);
      sumDelivery += Number(r.deliveryExperience || ov);
      sumStaff += Number(r.staffBehaviour || ov);
      sumClean += Number(r.cleanlinessFinishing || ov);

      const dayKey = toIstDateKey(r.submittedAt);
      const bucket = trendMap.get(dayKey) || { date: dayKey, count: 0, totalStars: 0 };
      bucket.count += 1;
      bucket.totalStars += ov;
      trendMap.set(dayKey, bucket);
    }

    const totalFeedback = rows.length;
    const avg = (sum: number) =>
      totalFeedback > 0 ? Number((sum / totalFeedback).toFixed(2)) : 0;

    const trends = Array.from(trendMap.values())
      .sort((a, b) => a.date.localeCompare(b.date))
      .slice(-30)
      .map((t) => ({
        date: t.date,
        count: t.count,
        avgRating: Number((t.totalStars / t.count).toFixed(2)),
      }));

    const items = rows.map((r: any) => {
      const orderItems = Array.isArray(r.order?.items) ? r.order.items : [];
      const itemsSummary = orderItems
        .map((it: any) => {
          const name = String(it?.service?.itemName || 'Garment').replace(/^\[ARCHIVED\]\s*/, '');
          const svc = String(it?.service?.serviceType || '').trim();
          return `${it.quantity || 1}x ${name}${svc ? ` (${svc})` : ''}`;
        })
        .join(', ');

      return {
        id: r.id,
        orderId: r.orderId,
        orderNumber: r.order?.orderNumber || '',
        customerName: r.customerName,
        customerPhone: r.order?.customer?.phone || '',
        overallRating: r.overallRating,
        serviceQuality: r.serviceQuality,
        deliveryExperience: r.deliveryExperience,
        staffBehaviour: r.staffBehaviour,
        cleanlinessFinishing: r.cleanlinessFinishing,
        comments: r.comments,
        submittedAt: r.submittedAt,
        orderTotalAmount: Number(r.order?.totalAmount || 0),
        orderPaymentStatus: r.order?.paymentStatus || '',
        orderDeliveredAt: r.order?.deliveredAt || null,
        itemsSummary,
      };
    });

    return {
      totalFeedback,
      averageRating: avg(sumOverall),
      categoryAverages: {
        serviceQuality: avg(sumQuality),
        deliveryExperience: avg(sumDelivery),
        staffBehaviour: avg(sumStaff),
        cleanlinessFinishing: avg(sumClean),
      },
      starCounts,
      trends,
      items,
    };
  }

  async getProFeedbackById(tenantId: string, feedbackId: string) {
    await this.loadAndVerifyProTenant(tenantId);
    const row = await this.customerFeedbackDelegate.findFirst({
      where: { id: feedbackId, tenantId },
      include: {
        order: {
          include: {
            customer: { select: { id: true, name: true, phone: true } },
            items: {
              include: {
                service: { select: { id: true, itemName: true, serviceType: true, category: true } },
              },
            },
          },
        },
      },
    });
    if (!row) {
      throw new NotFoundException('Feedback entry not found.');
    }
    return row;
  }

  async exportProFeedbackCsv(tenantId: string, filter: FeedbackQueryFilter): Promise<string> {
    const summary = await this.getProFeedbackSummary(tenantId, filter);
    const headers = [
      'Submitted At',
      'Order ID',
      'Customer Name',
      'Customer Phone',
      'Overall Rating',
      'Service Quality',
      'Delivery Experience',
      'Staff Behaviour',
      'Cleanliness & Finishing',
      'Comments',
      'Order Amount (INR)',
      'Items',
    ];
    const lines = [headers.map(escapeCsvCell).join(',')];
    for (const item of summary.items) {
      lines.push(
        [
          new Date(item.submittedAt).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' }),
          item.orderNumber,
          item.customerName,
          item.customerPhone,
          item.overallRating,
          item.serviceQuality,
          item.deliveryExperience,
          item.staffBehaviour,
          item.cleanlinessFinishing,
          item.comments || '',
          item.orderTotalAmount,
          item.itemsSummary,
        ]
          .map(escapeCsvCell)
          .join(','),
      );
    }
    return lines.join('\r\n');
  }
}
