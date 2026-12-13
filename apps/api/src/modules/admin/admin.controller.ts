import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Query,
  Body,
  Param,
  Req,
  Headers,
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { randomBytes, scryptSync } from 'crypto';
import { PrismaService } from '../../common/prisma/prisma.service';
import { verifyRequestSession } from '../../common/auth/session.util';
import { StoreService } from '../store/store.service';
import { runtimeCache } from '../../common/cache/runtime-cache';

const DEFAULT_ZERO_CATALOG = [
  { category: 'Garments', itemName: '2-Piece Suit', serviceType: 'Dry Clean', basePrice: 0 },
  { category: 'Garments', itemName: 'Blazer / Coat', serviceType: 'Dry Clean', basePrice: 0 },
  { category: 'Garments', itemName: 'Formal Shirt', serviceType: 'Dry Clean', basePrice: 0 },
  { category: 'Garments', itemName: 'Trousers / Jeans', serviceType: 'Dry Clean', basePrice: 0 },
  { category: 'Indian Wear', itemName: 'Silk Saree', serviceType: 'Dry Clean', basePrice: 0 },
  { category: 'Indian Wear', itemName: 'Silk Saree', serviceType: 'Rolling & Polish', basePrice: 0 },
  { category: 'Indian Wear', itemName: 'Heavy Lehenga', serviceType: 'Dry Clean', basePrice: 0 },
  { category: 'Indian Wear', itemName: 'Kurta Pyjama', serviceType: 'Dry Clean', basePrice: 0 },
  { category: 'Daily Laundry', itemName: 'Shirt / T-Shirt', serviceType: 'Steam Press', basePrice: 0 },
  { category: 'Home', itemName: 'Double Blanket', serviceType: 'Dry Clean', basePrice: 0 },
  { category: 'Home', itemName: 'Curtain (Per Panel)', serviceType: 'Dry Clean', basePrice: 0 },
  { category: 'Accessories', itemName: 'Sneakers / Shoes', serviceType: 'Shoe Spa', basePrice: 0 },
];

const PLAN_CONFIG = {
  TRIAL: { waQuotaMonthly: 150, maxStaffCount: 1, monthlyPrice: 0, annualPrice: 0 },
  STARTER: { waQuotaMonthly: 800, maxStaffCount: 1, monthlyPrice: 999, annualPrice: 9990 },
  GROWTH: { waQuotaMonthly: 2500, maxStaffCount: 5, monthlyPrice: 1499, annualPrice: 14990 },
  PRO: { waQuotaMonthly: 6000, maxStaffCount: 999, monthlyPrice: 2499, annualPrice: 24990 },
} as const;

type SupportedPlanTier = keyof typeof PLAN_CONFIG;

let bcryptLib: any = null;
try {
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  bcryptLib = require('bcryptjs');
} catch {
  bcryptLib = null;
}

function hashPassword(plain: string): string {
  if (bcryptLib) return bcryptLib.hashSync(plain, 10);
  const salt = randomBytes(16).toString('hex');
  return `scrypt:${salt}:${scryptSync(plain, salt, 64).toString('hex')}`;
}

function normalizePhone(raw: string): string {
  const digits = (raw || '').replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('91')) return digits.slice(2);
  if (digits.length === 11 && digits.startsWith('0')) return digits.slice(1);
  return digits;
}

function normalizePlanTier(raw?: string): SupportedPlanTier {
  const upper = String(raw || 'TRIAL').trim().toUpperCase();
  if (upper === 'STARTER' || upper === 'GROWTH' || upper === 'PRO' || upper === 'TRIAL') {
    return upper;
  }
  return 'TRIAL';
}

@Controller(['admin', 'api/v1/admin'])
export class AdminController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storeService: StoreService,
  ) {}

  private requireSuperAdmin(req: any, authHeader?: string) {
    const claims = verifyRequestSession(req, authHeader);
    if (String(claims.role || '').toUpperCase() !== 'SUPER_ADMIN') {
      throw new ForbiddenException('Super Admin access required.');
    }
    return claims;
  }

  private async generateNextStoreCode(): Promise<string> {
    const tenants = await this.prisma.tenant.findMany({
      select: { storeCode: true },
    });

    let maxNum = 0;
    const existingCodes = new Set<string>();

    for (const t of tenants) {
      const code = (t.storeCode || '').trim().toUpperCase();
      if (code) existingCodes.add(code);
      const match = code.match(/^ST(\d+)$/);
      if (match) {
        const parsed = parseInt(match[1], 10);
        if (!Number.isNaN(parsed) && parsed > maxNum) {
          maxNum = parsed;
        }
      }
    }

    let nextNum = Math.max(maxNum + 1, tenants.length + 1);
    let candidate = `ST${String(nextNum).padStart(2, '0')}`;
    while (existingCodes.has(candidate)) {
      nextNum += 1;
      candidate = `ST${String(nextNum).padStart(2, '0')}`;
    }
    return candidate;
  }

  @Get('next-store-code')
  async getNextStoreCode(@Req() req: any, @Headers('authorization') authHeader?: string) {
    this.requireSuperAdmin(req, authHeader);
    const nextStoreCode = await this.generateNextStoreCode();
    return { nextStoreCode };
  }

  @Get('tenants')
  async listTenants(@Req() req: any, @Headers('authorization') authHeader?: string) {
    this.requireSuperAdmin(req, authHeader);
    return this.prisma.tenant.findMany({
      include: {
        users: {
          where: { role: 'OWNER' },
          select: { id: true, name: true, phone: true, role: true, isActive: true, createdAt: true },
        },
        _count: { select: { orders: true, whatsappLogs: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  @Get('owners')
  async listRegisteredOwners(@Req() req: any, @Headers('authorization') authHeader?: string) {
    this.requireSuperAdmin(req, authHeader);
    const owners = await this.prisma.user.findMany({
      where: { role: 'OWNER' },
      include: {
        tenant: {
          include: {
            _count: { select: { orders: true, whatsappLogs: true } },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    return owners.map((o) => {
      const t: any = o.tenant || {};
      return {
        id: o.id,
        name: o.name,
        phone: o.phone,
        role: o.role,
        isActive: o.isActive,
        createdAt: o.createdAt,
        tenantId: o.tenantId,
        storeName: t.name || 'Store',
        storeCode: t.storeCode || '',
        upiVpa: t.upiVpa || '',
        upiId: t.upiVpa || '',
        planTier: t.planTier || 'TRIAL',
        subscriptionStatus: t.subscriptionStatus || 'TRIALING',
        billingCycle: t.billingCycle || 'MONTHLY',
        trialEndsAt: t.trialEndsAt || null,
        currentPeriodStart: t.currentPeriodStart || null,
        currentPeriodEnd: t.currentPeriodEnd || null,
        maxStaffCount: t.maxStaffCount ?? 1,
        waQuotaMonthly: t.waQuotaMonthly ?? 150,
        ordersCount: t?._count?.orders || 0,
        whatsappSentCount: t?._count?.whatsappLogs || 0,
      };
    });
  }

  @Post('tenants')
  async createTenant(
    @Req() req: any,
    @Headers('authorization') authHeader: string | undefined,
    @Body()
    body: {
      storeName?: string;
      storeCode?: string;
      ownerName?: string;
      ownerPhone?: string;
      ownerPassword?: string;
      upiId?: string;
      upiVpa?: string;
      planTier?: string;
      billingCycle?: 'MONTHLY' | 'ANNUAL';
      subscriptionStatus?: string;
      trialEndsAt?: string | null;
      currentPeriodStart?: string | null;
      currentPeriodEnd?: string | null;
      waQuotaMonthly?: number;
      maxStaffCount?: number;
      subscriptionNotes?: string;
    },
  ) {
    const claims = this.requireSuperAdmin(req, authHeader);

    const storeName = (body.storeName || '').trim();
    const ownerName = (body.ownerName || '').trim();
    const ownerPhone = normalizePhone(body.ownerPhone || '');
    const ownerPassword = (body.ownerPassword || 'Owner@123').trim();

    if (!storeName || !ownerName || ownerPhone.length < 10) {
      throw new BadRequestException(
        'Store name, owner name, and 10-digit mobile number are required.',
      );
    }
    if (ownerPassword.length < 6) {
      throw new BadRequestException('Initial owner password must be at least 6 characters.');
    }

    const existingPhone = await this.prisma.user.findFirst({ where: { phone: ownerPhone } });
    if (existingPhone) {
      throw new BadRequestException('A user with this mobile number already exists.');
    }

    const requestedCode = (body.storeCode || '').trim().toUpperCase();
    const storeCode = requestedCode || (await this.generateNextStoreCode());

    if (requestedCode) {
      const existingCode = await this.prisma.tenant.findFirst({ where: { storeCode } });
      if (existingCode) {
        throw new BadRequestException(`Store code "${storeCode}" is already in use.`);
      }
    }

    const planTier = normalizePlanTier(body.planTier);
    const preset = PLAN_CONFIG[planTier];
    const billingCycle =
      String(body.billingCycle || 'MONTHLY').toUpperCase() === 'ANNUAL' ? 'ANNUAL' : 'MONTHLY';
    const isTrial = planTier === 'TRIAL';
    const now = new Date();
    const days = isTrial ? 30 : billingCycle === 'ANNUAL' ? 365 : 30;
    const computedEnd = new Date(now.getTime() + days * 24 * 60 * 60 * 1000);

    const trialEndsAt = isTrial
      ? body.trialEndsAt
        ? new Date(body.trialEndsAt)
        : computedEnd
      : null;
    const currentPeriodStart = !isTrial
      ? body.currentPeriodStart
        ? new Date(body.currentPeriodStart)
        : now
      : null;
    const currentPeriodEnd = !isTrial
      ? body.currentPeriodEnd
        ? new Date(body.currentPeriodEnd)
        : computedEnd
      : null;

    const waQuotaMonthly =
      body.waQuotaMonthly !== undefined ? Number(body.waQuotaMonthly) : preset.waQuotaMonthly;
    const maxStaffCount =
      body.maxStaffCount !== undefined ? Number(body.maxStaffCount) : preset.maxStaffCount;

    const normalizedUpiVpa = (body.upiVpa ?? body.upiId ?? '').trim() || null;

    const tenant = await this.prisma.tenant.create({
      data: {
        name: storeName,
        storeCode,
        phone: ownerPhone,
        ...(normalizedUpiVpa ? { upiVpa: normalizedUpiVpa } : {}),
        planTier,
        subscriptionStatus:
          body.subscriptionStatus || (isTrial ? 'TRIALING' : 'ACTIVE'),
        billingCycle,
        trialEndsAt,
        currentPeriodStart,
        currentPeriodEnd,
        maxStaffCount,
        waQuotaMonthly,
        status: isTrial ? 'TRIAL' : 'ACTIVE',
        users: {
          create: {
            name: ownerName,
            phone: ownerPhone,
            role: 'OWNER',
            passwordHash: hashPassword(ownerPassword),
            isActive: true,
          },
        },
        services: {
          create: DEFAULT_ZERO_CATALOG.map((item) => ({
            category: item.category,
            itemName: item.itemName,
            serviceType: item.serviceType,
            basePrice: 0,
            isActive: true,
          })),
        },
        ...(!isTrial && currentPeriodStart && currentPeriodEnd
          ? {
              subscriptionPayments: {
                create: {
                  planTier,
                  billingCycle,
                  baseAmount:
                    billingCycle === 'ANNUAL' ? preset.annualPrice : preset.monthlyPrice,
                  gstAmount: 0,
                  totalAmount:
                    billingCycle === 'ANNUAL' ? preset.annualPrice : preset.monthlyPrice,
                  paymentProvider: 'MANUAL_ADMIN',
                  status: 'PAID',
                  periodStart: currentPeriodStart,
                  periodEnd: currentPeriodEnd,
                  createdByUserId: claims?.sub || claims?.userId || null,
                  notes: body.subscriptionNotes || 'Provisioned during store onboarding',
                },
              },
            }
          : {}),
      } as any,
      include: { users: true },
    });

    await this.storeService.seedDefaultRatesForTenant(tenant.id).catch(() => {});
    runtimeCache.invalidateTenant(tenant.id);
    runtimeCache.invalidatePrefix('public:stores');

    return { tenant, temporaryPassword: ownerPassword };
  }

  @Patch('tenants/:id/subscription')
  async updateTenantSubscription(
    @Req() req: any,
    @Headers('authorization') authHeader: string | undefined,
    @Param('id') id: string,
    @Body()
    body: {
      planTier?: string;
      subscriptionStatus?: string;
      billingCycle?: 'MONTHLY' | 'ANNUAL';
      trialEndsAt?: string | null;
      currentPeriodStart?: string | null;
      currentPeriodEnd?: string | null;
      extendDays?: number;
      waQuotaMonthly?: number;
      maxStaffCount?: number;
      notes?: string;
    },
  ) {
    const claims = this.requireSuperAdmin(req, authHeader);
    const existing: any = await this.prisma.tenant.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Store not found.');

    const nextTier = body.planTier
      ? normalizePlanTier(body.planTier)
      : normalizePlanTier(existing.planTier);
    const preset = PLAN_CONFIG[nextTier];
    const nextCycle =
      body.billingCycle
        ? String(body.billingCycle).toUpperCase() === 'ANNUAL'
          ? 'ANNUAL'
          : 'MONTHLY'
        : existing.billingCycle || 'MONTHLY';

    const isTrial = nextTier === 'TRIAL';
    let nextTrialEndsAt =
      body.trialEndsAt !== undefined
        ? body.trialEndsAt
          ? new Date(body.trialEndsAt)
          : null
        : existing.trialEndsAt || null;

    let nextPeriodStart =
      body.currentPeriodStart !== undefined
        ? body.currentPeriodStart
          ? new Date(body.currentPeriodStart)
          : null
        : existing.currentPeriodStart || new Date();

    let nextPeriodEnd =
      body.currentPeriodEnd !== undefined
        ? body.currentPeriodEnd
          ? new Date(body.currentPeriodEnd)
          : null
        : existing.currentPeriodEnd || null;

    if (body.extendDays && Number(body.extendDays) > 0) {
      const addMs = Number(body.extendDays) * 24 * 60 * 60 * 1000;
      if (isTrial) {
        const baseMs = Math.max(
          Date.now(),
          nextTrialEndsAt ? new Date(nextTrialEndsAt).getTime() : 0,
        );
        nextTrialEndsAt = new Date(baseMs + addMs);
      } else {
        const baseMs = Math.max(
          Date.now(),
          nextPeriodEnd ? new Date(nextPeriodEnd).getTime() : 0,
        );
        nextPeriodStart = nextPeriodStart || new Date();
        nextPeriodEnd = new Date(baseMs + addMs);
      }
    }

    const updated = await this.prisma.tenant.update({
      where: { id },
      data: {
        planTier: nextTier,
        subscriptionStatus:
          body.subscriptionStatus || (isTrial ? 'TRIALING' : 'ACTIVE'),
        billingCycle: nextCycle,
        trialEndsAt: nextTrialEndsAt,
        currentPeriodStart: nextPeriodStart,
        currentPeriodEnd: nextPeriodEnd,
        waQuotaMonthly:
          body.waQuotaMonthly !== undefined
            ? Number(body.waQuotaMonthly)
            : preset.waQuotaMonthly,
        maxStaffCount:
          body.maxStaffCount !== undefined
            ? Number(body.maxStaffCount)
            : preset.maxStaffCount,
        status: isTrial ? 'TRIAL' : 'ACTIVE',
      } as any,
    });

    if (!isTrial && nextPeriodStart && nextPeriodEnd && body.extendDays) {
      const amount = nextCycle === 'ANNUAL' ? preset.annualPrice : preset.monthlyPrice;
      await (this.prisma as any).subscriptionPayment?.create?.({
        data: {
          tenantId: id,
          planTier: nextTier,
          billingCycle: nextCycle,
          baseAmount: amount,
          gstAmount: 0,
          totalAmount: amount,
          paymentProvider: 'MANUAL_ADMIN',
          status: 'PAID',
          periodStart: nextPeriodStart,
          periodEnd: nextPeriodEnd,
          createdByUserId: claims?.sub || claims?.userId || null,
          notes: body.notes || `Extended by ${body.extendDays} days by Super Admin`,
        },
      }).catch(() => null);
    }

    runtimeCache.invalidateTenant(id);
    runtimeCache.invalidatePrefix('public:stores');
    return updated;
  }

  @Patch('tenants/:id')
  async updateTenant(
    @Req() req: any,
    @Headers('authorization') authHeader: string | undefined,
    @Param('id') id: string,
    @Body() body: { waQuotaMonthly?: number; name?: string; upiId?: string; upiVpa?: string },
  ) {
    this.requireSuperAdmin(req, authHeader);
    const nextUpi = body.upiVpa !== undefined ? body.upiVpa : body.upiId;
    const updatedTenant = await this.prisma.tenant.update({
      where: { id },
      data: {
        ...(body.waQuotaMonthly !== undefined ? { waQuotaMonthly: Number(body.waQuotaMonthly) } : {}),
        ...(body.name?.trim() ? { name: body.name.trim() } : {}),
        ...(nextUpi !== undefined ? { upiVpa: nextUpi.trim() || null } : {}),
      } as any,
    });
    runtimeCache.invalidateTenant(id);
    runtimeCache.invalidatePrefix('public:stores');
    return updatedTenant;
  }

  @Patch('users/:userId')
  async updateStoreOwner(
    @Req() req: any,
    @Headers('authorization') authHeader: string | undefined,
    @Param('userId') userId: string,
    @Body() body: { name?: string; phone?: string; isActive?: boolean },
  ) {
    this.requireSuperAdmin(req, authHeader);
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new NotFoundException('Store owner not found.');

    const patch: any = {};
    if (body.name !== undefined) {
      const trimmed = body.name.trim();
      if (!trimmed) throw new BadRequestException('Owner name cannot be empty.');
      patch.name = trimmed;
    }
    if (body.phone !== undefined) {
      const normalized = normalizePhone(body.phone);
      if (normalized.length < 10) {
        throw new BadRequestException('Enter a valid 10-digit mobile number.');
      }
      const conflict = await this.prisma.user.findFirst({
        where: { phone: normalized, id: { not: user.id } },
      });
      if (conflict) {
        throw new BadRequestException('Another account already uses this mobile number.');
      }
      patch.phone = normalized;
    }
    if (body.isActive !== undefined) {
      patch.isActive = Boolean(body.isActive);
    }

    return this.prisma.user.update({
      where: { id: userId },
      data: patch,
      select: { id: true, name: true, phone: true, role: true, isActive: true, tenantId: true },
    });
  }

  @Post('users/:userId/reset-password')
  async resetOwnerPassword(
    @Req() req: any,
    @Headers('authorization') authHeader: string | undefined,
    @Param('userId') userId: string,
    @Body() body: { newPassword?: string },
  ) {
    this.requireSuperAdmin(req, authHeader);
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new NotFoundException('User not found.');

    const newPassword = (body.newPassword || 'Owner@123').trim();
    if (newPassword.length < 6) {
      throw new BadRequestException('Password must be at least 6 characters.');
    }

    await this.prisma.user.update({
      where: { id: userId },
      data: { passwordHash: hashPassword(newPassword) },
    });

    return { success: true, name: user.name, phone: user.phone, newPassword };
  }

  @Get('analytics')
  async getVisitorAnalytics(
    @Req() req: any,
    @Headers('authorization') authHeader?: string,
    @Query('range') rangeRaw?: string,
    @Query('device') deviceRaw?: string,
    @Query('scroll') scrollRaw?: string,
    @Query('role') roleRaw?: string,
    @Query('search') searchRaw?: string,
    @Query('limit') limitRaw?: string,
  ) {
    this.requireSuperAdmin(req, authHeader);

    const range = String(rangeRaw || '7d').trim().toLowerCase();
    const now = new Date();
    let sinceDate: Date | null = null;
    if (range === 'today') {
      const istTodayKey = now.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
      sinceDate = new Date(`${istTodayKey}T00:00:00.000+05:30`);
    } else if (range === '24h') {
      sinceDate = new Date(now.getTime() - 24 * 60 * 60 * 1000);
    } else if (range === '7d') {
      sinceDate = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
    } else if (range === '30d') {
      sinceDate = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
    }

    const windowWhere: any = sinceDate ? { startedAt: { gte: sinceDate } } : {};
    const allWindowRows = await this.prisma.siteVisit.findMany({
      where: windowWhere,
      select: {
        visitorId: true,
        ipAddress: true,
        locationLabel: true,
        locationUrl: true,
        latitude: true,
        longitude: true,
        deviceType: true,
        durationSeconds: true,
        maxScrollDepth: true,
        fullScrolled: true,
        path: true,
        lastSeenAt: true,
      },
    });

    const uniqueVisitorsSet = new Set<string>();
    const uniqueIpsSet = new Set<string>();
    const liveThresholdMs = now.getTime() - 2 * 60 * 1000;
    let liveActiveNow = 0;
    let totalDuration = 0;
    let fullScrollCount = 0;
    const deviceBreakdown = { Mobile: 0, Tablet: 0, Desktop: 0 };
    const pageStatsMap = new Map<
      string,
      { path: string; visits: number; totalDuration: number; fullScrolled: number }
    >();

    for (const row of allWindowRows) {
      uniqueVisitorsSet.add(row.visitorId);
      if (row.ipAddress && row.ipAddress !== 'Unknown') uniqueIpsSet.add(row.ipAddress);
      if (row.lastSeenAt.getTime() >= liveThresholdMs) liveActiveNow += 1;
      totalDuration += row.durationSeconds || 0;
      if (row.fullScrolled) fullScrollCount += 1;

      if (row.deviceType === 'Mobile') deviceBreakdown.Mobile += 1;
      else if (row.deviceType === 'Tablet') deviceBreakdown.Tablet += 1;
      else deviceBreakdown.Desktop += 1;

      const pageKey = row.path || '/';
      const curPage = pageStatsMap.get(pageKey) || {
        path: pageKey,
        visits: 0,
        totalDuration: 0,
        fullScrolled: 0,
      };
      curPage.visits += 1;
      curPage.totalDuration += row.durationSeconds || 0;
      if (row.fullScrolled) curPage.fullScrolled += 1;
      pageStatsMap.set(pageKey, curPage);
    }

    const totalVisits = allWindowRows.length;
    const avgDurationSeconds =
      totalVisits > 0 ? Math.round(totalDuration / totalVisits) : 0;
    const fullScrollRatePct =
      totalVisits > 0 ? Math.round((fullScrollCount / totalVisits) * 100) : 0;

    const topPages = Array.from(pageStatsMap.values())
      .sort((a, b) => b.visits - a.visits)
      .slice(0, 8)
      .map((p) => ({
        path: p.path,
        visits: p.visits,
        avgDurationSeconds: p.visits > 0 ? Math.round(p.totalDuration / p.visits) : 0,
        fullScrollRatePct: p.visits > 0 ? Math.round((p.fullScrolled / p.visits) * 100) : 0,
      }));

    const listWhere: any = { ...windowWhere };
    const device = String(deviceRaw || 'ALL').trim();
    if (device === 'Mobile' || device === 'Tablet' || device === 'Desktop') {
      listWhere.deviceType = device;
    }

    const scroll = String(scrollRaw || 'ALL').trim().toUpperCase();
    if (scroll === 'FULL') listWhere.fullScrolled = true;
    else if (scroll === 'PARTIAL') listWhere.fullScrolled = false;

    const role = String(roleRaw || 'ALL').trim().toUpperCase();
    if (role === 'GUEST') listWhere.userRole = 'GUEST';
    else if (role === 'STORE') listWhere.userRole = { in: ['OWNER', 'STAFF'] };
    else if (role === 'ADMIN') listWhere.userRole = 'SUPER_ADMIN';

    const search = String(searchRaw || '').trim();
    if (search) {
      listWhere.OR = [
        { ipAddress: { contains: search, mode: 'insensitive' } },
        { locationLabel: { contains: search, mode: 'insensitive' } },
        { path: { contains: search, mode: 'insensitive' } },
        { osName: { contains: search, mode: 'insensitive' } },
        { browserName: { contains: search, mode: 'insensitive' } },
        { deviceModel: { contains: search, mode: 'insensitive' } },
        { visitorId: { contains: search, mode: 'insensitive' } },
      ];
    }

    const parsedLimit = Number(limitRaw);
    const take = Number.isFinite(parsedLimit)
      ? Math.max(10, Math.min(250, Math.round(parsedLimit)))
      : 150;

    const visits = await this.prisma.siteVisit.findMany({
      where: listWhere,
      orderBy: { lastSeenAt: 'desc' },
      take,
      select: {
        id: true,
        visitKey: true,
        visitorId: true,
        ipAddress: true,
        deviceType: true,
        deviceModel: true,
        osName: true,
        browserName: true,
        screenWidth: true,
        screenHeight: true,
        path: true,
        referrer: true,
        durationSeconds: true,
        maxScrollDepth: true,
        fullScrolled: true,
        userRole: true,
        startedAt: true,
        lastSeenAt: true,
      },
    });

    return {
      summary: {
        totalVisits,
        uniqueVisitors: uniqueVisitorsSet.size,
        uniqueIps: uniqueIpsSet.size,
        liveActiveNow,
        avgDurationSeconds,
        fullScrollCount,
        fullScrollRatePct,
        deviceBreakdown,
        topPages,
      },
      visits,
    };
  }

  @Delete('analytics')
  async clearVisitorAnalytics(
    @Req() req: any,
    @Headers('authorization') authHeader?: string,
    @Query('olderThanDays') olderThanDaysRaw?: string,
  ) {
    this.requireSuperAdmin(req, authHeader);
    const days = Number(olderThanDaysRaw);
    if (Number.isFinite(days) && days > 0) {
      const cutoff = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
      const res = await this.prisma.siteVisit.deleteMany({
        where: { lastSeenAt: { lt: cutoff } },
      });
      return { deleted: res.count };
    }
    const res = await this.prisma.siteVisit.deleteMany({});
    return { deleted: res.count };
  }
}
