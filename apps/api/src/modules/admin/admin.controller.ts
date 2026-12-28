import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Body,
  Param,
  Query,
  Req,
  Headers,
  BadRequestException,
  ForbiddenException,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { createHash, randomBytes, scryptSync } from 'crypto';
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

const ACTIVATION_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const ACTIVATION_TTL_MS = 24 * 60 * 60 * 1000;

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

function generateEightCharCode(): string {
  const bytes = randomBytes(8);
  let out = '';
  for (let i = 0; i < 8; i++) {
    out += ACTIVATION_ALPHABET[bytes[i] % ACTIVATION_ALPHABET.length];
  }
  return out;
}

function hashActivationCode(code: string): string {
  const normalized = String(code || '').trim().toUpperCase();
  const pepper =
    process.env.ACTIVATION_CODE_SECRET ||
    process.env.JWT_SECRET ||
    'vastradesk-activation';
  return createHash('sha256').update(`${pepper}:${normalized}`).digest('hex');
}

function normalizePhone(raw: string): string {
  const digits = (raw || '').replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('91')) return digits.slice(2);
  if (digits.length === 11 && digits.startsWith('0')) return digits.slice(1);
  return digits;
}

function normalizeUsername(raw?: string | null): string | null {
  const cleaned = String(raw || '').trim().toLowerCase();
  return cleaned ? cleaned : null;
}

function normalizePlanTier(raw?: string | null, legacyStatus?: string | null): SupportedPlanTier {
  const statusUpper = String(legacyStatus || '').trim().toUpperCase();
  const upper = String(raw || '').trim().toUpperCase();
  if (statusUpper === 'TRIALING' || upper === 'TRIAL' || !upper) {
    return 'TRIAL';
  }
  if (upper === 'STARTER' || upper === 'GROWTH' || upper === 'PRO') {
    return upper;
  }
  return 'TRIAL';
}

function computeTenantQuotaSummary(tenant: any) {
  const t = tenant || {};
  const tier = normalizePlanTier(t.planTier, t.subscriptionStatus || t.status);
  const monthlyQuota = Math.max(
    0,
    Number(t.waQuotaMonthly ?? PLAN_CONFIG[tier].waQuotaMonthly),
  );
  const usedCurrent = Math.max(0, Number(t.waUsedCurrent ?? 0));
  const addonRemaining = Math.max(0, Number(t.waAddonRemaining ?? 0));
  const baseRemaining = Math.max(0, monthlyQuota - usedCurrent);
  const totalQuota = monthlyQuota + addonRemaining;
  const remainingQuota = baseRemaining + addonRemaining;

  return {
    monthlyQuota,
    usedCurrent,
    addonRemaining,
    totalQuota,
    remainingQuota,
  };
}

function isMissingColumnError(err: any): boolean {
  const code = String(err?.code || err?.meta?.code || '');
  const msg = String(err?.message || '');
  return code === 'P2022' || msg.includes('42703') || /column .* does not exist/i.test(msg);
}

@Controller(['admin', 'api/v1/admin'])
export class AdminController {
  private readonly logger = new Logger(AdminController.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly storeService: StoreService,
  ) {}

  private get siteVisitModel(): any {
    return (this.prisma as any).siteVisit ?? null;
  }

  private requireSuperAdmin(req: any, authHeader?: string) {
    const claims = verifyRequestSession(req, authHeader);
    if (String(claims.role || '').toUpperCase() !== 'SUPER_ADMIN') {
      throw new ForbiddenException('Super Admin access required.');
    }
    return claims;
  }

  private async dispatchActivationWhatsApp(params: {
    phone: string;
    ownerName: string;
    storeName: string;
    code: string;
    tenantId?: string | null;
  }): Promise<'SENT' | 'FAILED'> {
    const digits = normalizePhone(params.phone);
    const e164 = digits.length === 10 ? `91${digits}` : digits;
    const token =
      process.env.META_ACCESS_TOKEN ||
      process.env.WHATSAPP_ACCESS_TOKEN ||
      process.env.WA_ACCESS_TOKEN;
    const phoneNumberId =
      process.env.META_PHONE_NUMBER_ID ||
      process.env.WHATSAPP_PHONE_NUMBER_ID ||
      process.env.WA_PHONE_NUMBER_ID;
    const graphVersion = (process.env.META_GRAPH_VERSION || 'v26.0').trim();
    const templateLang = (process.env.META_TEMPLATE_LANG || 'en_US').trim();
    const templateName =
      process.env.META_WA_TEMPLATE_OWNER_ACTIVATION ||
      process.env.WHATSAPP_ACTIVATION_TEMPLATE ||
      'vastradesk_owner_code';
    const activationCategory = String(
      process.env.META_WA_ACTIVATION_CATEGORY || 'AUTHENTICATION',
    )
      .trim()
      .toUpperCase();
    const templateComponents =
      activationCategory === 'UTILITY'
        ? [
            {
              type: 'body',
              parameters: [
                { type: 'text', text: params.ownerName },
                { type: 'text', text: params.storeName },
                { type: 'text', text: params.code },
              ],
            },
          ]
        : [
            {
              type: 'body',
              parameters: [{ type: 'text', text: params.code }],
            },
            {
              type: 'button',
              sub_type: 'url',
              index: '0',
              parameters: [{ type: 'text', text: params.code }],
            },
          ];

    let status: 'SENT' | 'FAILED' = 'FAILED';
    let providerMessageId: string | null = null;
    let errorMessage: string | null =
      'WhatsApp credentials missing; share activation code manually from Super Admin.';

    if (token && phoneNumberId && typeof fetch === 'function') {
      try {
        const resp = await fetch(
          `https://graph.facebook.com/${graphVersion}/${phoneNumberId}/messages`,
          {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${token}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              messaging_product: 'whatsapp',
              to: e164,
              type: 'template',
              template: {
                name: templateName,
                language: { code: templateLang },
                components: templateComponents,
              },
            }),
          },
        );
        const json: any = await resp.json().catch(() => ({}));
        if (resp.ok) {
          status = 'SENT';
          providerMessageId = json?.messages?.[0]?.id || null;
          errorMessage = null;
        } else {
          status = 'FAILED';
          errorMessage =
            json?.error?.error_data?.details ||
            json?.error?.message ||
            `HTTP ${resp.status}`;
          this.logger.warn(
            `Activation WhatsApp [${templateName}] failed for ${e164}: ${errorMessage}`,
          );
        }
      } catch (err: any) {
        status = 'FAILED';
        errorMessage = err?.message || 'WhatsApp dispatch failed';
        this.logger.warn(
          `Activation WhatsApp [${templateName}] error for ${e164}: ${errorMessage}`,
        );
      }
    }

    if (params.tenantId) {
      await (this.prisma as any).whatsAppLog
        ?.create?.({
          data: {
            tenantId: params.tenantId,
            customerPhone: digits,
            templateName,
            status,
            providerMessageId,
            errorMessage,
          },
        })
        .catch(() => null);
    }

    return status;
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
    let rows: any[];
    try {
      rows = await this.prisma.tenant.findMany({
        include: {
          users: {
            where: { role: 'OWNER' },
            select: {
              id: true,
              name: true,
              phone: true,
              username: true,
              role: true,
              isActive: true,
              mustChangePassword: true,
              activationDeliveryStatus: true,
              createdAt: true,
            } as any,
          },
          _count: { select: { orders: true, whatsappLogs: true } },
        },
        orderBy: { createdAt: 'desc' },
      });
    } catch (err: any) {
      if (!isMissingColumnError(err)) throw err;
      rows = await this.prisma.tenant.findMany({
        select: {
          id: true,
          name: true,
          storeCode: true,
          phone: true,
          upiVpa: true,
          planTier: true,
          waQuotaMonthly: true,
          waUsedCurrent: true,
          waAddonRemaining: true,
          status: true,
          createdAt: true,
          users: {
            where: { role: 'OWNER' },
            select: {
              id: true,
              name: true,
              phone: true,
              role: true,
              isActive: true,
              createdAt: true,
            },
          },
          _count: { select: { orders: true, whatsappLogs: true } },
        } as any,
        orderBy: { createdAt: 'desc' },
      });
    }

    return rows.map((t: any) => {
      const quota = computeTenantQuotaSummary(t);
      return {
        ...t,
        waQuotaMonthly: quota.monthlyQuota,
        waUsedCurrent: quota.usedCurrent,
        waAddonRemaining: quota.addonRemaining,
        totalQuota: quota.totalQuota,
        remainingQuota: quota.remainingQuota,
        quota,
      };
    });
  }

  @Get('owners')
  async listRegisteredOwners(@Req() req: any, @Headers('authorization') authHeader?: string) {
    this.requireSuperAdmin(req, authHeader);
    let owners: any[];
    try {
      owners = await this.prisma.user.findMany({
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
    } catch (err: any) {
      if (!isMissingColumnError(err)) throw err;
      owners = await this.prisma.user.findMany({
        where: { role: 'OWNER' },
        select: {
          id: true,
          name: true,
          phone: true,
          role: true,
          isActive: true,
          createdAt: true,
          tenantId: true,
          tenant: {
            select: {
              id: true,
              name: true,
              storeCode: true,
              upiVpa: true,
              planTier: true,
              waQuotaMonthly: true,
              waUsedCurrent: true,
              waAddonRemaining: true,
              status: true,
              _count: { select: { orders: true, whatsappLogs: true } },
            },
          },
        } as any,
        orderBy: { createdAt: 'desc' },
      });
    }

    return owners.map((o: any) => {
      const t: any = o.tenant || {};
      const resolvedTier = normalizePlanTier(t.planTier, t.subscriptionStatus || t.status);
      const defaultStaff = PLAN_CONFIG[resolvedTier].maxStaffCount;
      const quota = computeTenantQuotaSummary(t);
      const resolvedStatus =
        t.subscriptionStatus ||
        (t.status === 'SUSPENDED' || t.status === 'EXPIRED' ? t.status : 'ACTIVE');

      return {
        id: o.id,
        name: o.name,
        phone: o.phone,
        username: o.username || null,
        role: o.role,
        isActive: o.isActive,
        mustChangePassword: Boolean(o.mustChangePassword),
        activationDeliveryStatus: o.activationDeliveryStatus || 'NOT_REQUIRED',
        createdAt: o.createdAt,
        tenantId: o.tenantId,
        storeName: t.name || 'Store',
        storeCode: t.storeCode || '',
        address: t.address || '',
        servicePincodes: Array.isArray(t.servicePincodes) ? t.servicePincodes : [],
        pickupEnabled: Boolean(t.pickupEnabled),
        upiVpa: t.upiVpa || '',
        upiId: t.upiVpa || '',
        planTier: resolvedTier,
        subscriptionStatus: resolvedStatus,
        billingCycle: t.billingCycle || 'MONTHLY',
        trialEndsAt: t.trialEndsAt || null,
        currentPeriodStart: t.currentPeriodStart || null,
        currentPeriodEnd: t.currentPeriodEnd || null,
        maxStaffCount: t.maxStaffCount ?? defaultStaff,
        waQuotaMonthly: quota.monthlyQuota,
        waUsedCurrent: quota.usedCurrent,
        waAddonRemaining: quota.addonRemaining,
        totalQuota: quota.totalQuota,
        remainingQuota: quota.remainingQuota,
        quota,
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
      ownerUsername?: string;
      ownerPhone?: string;
      ownerPassword?: string;
      mustChangePassword?: boolean;
      upiId?: string;
      upiVpa?: string;
      address?: string;
      pincode?: string;
      servicePincodes?: string[] | string;
      pickupEnabled?: boolean;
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
    const ownerUsername = normalizeUsername(body.ownerUsername);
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

    if (ownerUsername) {
      try {
        const existingUsername = await (this.prisma.user as any).findFirst({
          where: { username: ownerUsername },
        });
        if (existingUsername) {
          throw new BadRequestException('This login username is already taken.');
        }
      } catch (err: any) {
        if (!isMissingColumnError(err)) throw err;
      }
    }

    const requestedCode = (body.storeCode || '').trim().toUpperCase();
    const storeCode = requestedCode || (await this.generateNextStoreCode());

    if (requestedCode) {
      const existingCode = await this.prisma.tenant.findFirst({ where: { storeCode } });
      if (existingCode) {
        throw new BadRequestException(`Store code "${storeCode}" is already in use.`);
      }
    }

    const planTier = normalizePlanTier(body.planTier, body.subscriptionStatus);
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
    const normalizedAddress = (body.address || '').trim() || null;
    const parsedPincodes = this.normalizeServicePincodes(body.servicePincodes, body.pincode);
    const resolvedPickupEnabled =
      body.pickupEnabled !== undefined
        ? Boolean(body.pickupEnabled)
        : parsedPincodes.length > 0;

    const forceChange = body.mustChangePassword !== false;
    const plainActivationCode = forceChange ? generateEightCharCode() : null;
    const activationCodeHash = plainActivationCode
      ? hashActivationCode(plainActivationCode)
      : null;
    const activationCodeExpiresAt = plainActivationCode
      ? new Date(now.getTime() + ACTIVATION_TTL_MS)
      : null;

    const ownerPasswordHash = hashPassword(ownerPassword);

    const fullUserCreate: any = {
      name: ownerName,
      phone: ownerPhone,
      ...(ownerUsername ? { username: ownerUsername } : {}),
      role: 'OWNER',
      passwordHash: ownerPasswordHash,
      isActive: true,
      mustChangePassword: forceChange,
      activationCodeHash,
      activationCodeExpiresAt,
      activationAttempts: 0,
      activationDeliveryStatus: forceChange ? 'QUEUED' : 'NOT_REQUIRED',
      activationSentAt: forceChange ? now : null,
    };

    const fullTenantData: any = {
      name: storeName,
      storeCode,
      phone: ownerPhone,
      ...(normalizedUpiVpa ? { upiVpa: normalizedUpiVpa } : {}),
      ...(normalizedAddress ? { address: normalizedAddress } : {}),
      servicePincodes: parsedPincodes,
      pickupEnabled: resolvedPickupEnabled,
      planTier,
      subscriptionStatus: isTrial ? 'TRIALING' : body.subscriptionStatus || 'ACTIVE',
      billingCycle,
      trialEndsAt,
      currentPeriodStart,
      currentPeriodEnd,
      maxStaffCount,
      waQuotaMonthly,
      status: isTrial ? 'TRIAL' : 'ACTIVE',
      users: { create: fullUserCreate },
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
    };

    let tenant: any;
    try {
      tenant = await this.prisma.tenant.create({
        data: fullTenantData,
        include: { users: true },
      });
    } catch (err: any) {
      if (!isMissingColumnError(err)) throw err;
      tenant = await this.prisma.tenant.create({
        data: {
          name: storeName,
          storeCode,
          phone: ownerPhone,
          ...(normalizedUpiVpa ? { upiVpa: normalizedUpiVpa } : {}),
          planTier,
          waQuotaMonthly,
          status: isTrial ? 'TRIAL' : 'ACTIVE',
          users: {
            create: {
              name: ownerName,
              phone: ownerPhone,
              role: 'OWNER',
              passwordHash: ownerPasswordHash,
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
        } as any,
        select: {
          id: true,
          name: true,
          storeCode: true,
          phone: true,
          upiVpa: true,
          planTier: true,
          waQuotaMonthly: true,
          status: true,
          users: {
            select: {
              id: true,
              name: true,
              phone: true,
              role: true,
              isActive: true,
              tenantId: true,
              createdAt: true,
            },
          },
        } as any,
      });
    }

    let deliveryStatus: 'SENT' | 'FAILED' | 'NOT_REQUIRED' = 'NOT_REQUIRED';
    const createdOwner = tenant?.users?.[0] || null;

    if (forceChange && plainActivationCode && createdOwner) {
      deliveryStatus = await this.dispatchActivationWhatsApp({
        phone: ownerPhone,
        ownerName,
        storeName,
        code: plainActivationCode,
        tenantId: tenant.id,
      });
      await (this.prisma.user as any)
        ?.update?.({
          where: { id: createdOwner.id },
          data: {
            activationDeliveryStatus: deliveryStatus,
            activationSentAt: new Date(),
          },
        })
        .catch(() => null);
    }

    await this.storeService.seedDefaultRatesForTenant(tenant.id).catch(() => {});
    runtimeCache.invalidateTenant(tenant.id);
    runtimeCache.invalidatePrefix('public:stores');
    runtimeCache.invalidatePrefix('public:pickup');

    return {
      tenant,
      owner: createdOwner,
      temporaryPassword: ownerPassword,
      ...(plainActivationCode ? { activationCode: plainActivationCode } : {}),
      activationDeliveryStatus: deliveryStatus,
    };
  }

  @Post('users/:userId/resend-activation')
  async resendActivationCode(
    @Req() req: any,
    @Headers('authorization') authHeader: string | undefined,
    @Param('userId') userId: string,
  ) {
    this.requireSuperAdmin(req, authHeader);
    const target: any = await this.prisma.user.findUnique({
      where: { id: userId },
      include: { tenant: true },
    });
    if (!target) throw new NotFoundException('Store owner not found.');

    const nextCode = generateEightCharCode();
    const nextHash = hashActivationCode(nextCode);
    const nextExpiry = new Date(Date.now() + ACTIVATION_TTL_MS);
    const storeName = target.tenant?.name || 'VastraDesk Store';

    const deliveryStatus = await this.dispatchActivationWhatsApp({
      phone: target.phone,
      ownerName: target.name,
      storeName,
      code: nextCode,
      tenantId: target.tenantId,
    });

    await (this.prisma.user as any)
      ?.update?.({
        where: { id: userId },
        data: {
          mustChangePassword: true,
          activationCodeHash: nextHash,
          activationCodeExpiresAt: nextExpiry,
          activationAttempts: 0,
          activationDeliveryStatus: deliveryStatus,
          activationSentAt: new Date(),
        },
      })
      .catch(() => null);

    return {
      success: true,
      userId: target.id,
      phone: target.phone,
      activationCode: nextCode,
      activationDeliveryStatus: deliveryStatus,
      expiresAt: nextExpiry.toISOString(),
    };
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
      setExpiryInDays?: number;
      waQuotaMonthly?: number;
      maxStaffCount?: number;
      notes?: string;
    },
  ) {
    const claims = this.requireSuperAdmin(req, authHeader);
    let existing: any;
    try {
      existing = await this.prisma.tenant.findUnique({ where: { id } });
    } catch (err: any) {
      if (!isMissingColumnError(err)) throw err;
      existing = await this.prisma.tenant.findUnique({
        where: { id },
        select: {
          id: true,
          planTier: true,
          waQuotaMonthly: true,
          waUsedCurrent: true,
          waAddonRemaining: true,
          status: true,
        } as any,
      });
    }
    if (!existing) throw new NotFoundException('Store not found.');

    const nextTier = body.planTier
      ? normalizePlanTier(body.planTier)
      : normalizePlanTier(existing.planTier, existing.subscriptionStatus || existing.status);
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

    if (
      typeof body.setExpiryInDays === 'number' &&
      Number.isFinite(body.setExpiryInDays) &&
      body.setExpiryInDays >= 0
    ) {
      const targetExpiry = new Date(
        Date.now() + Math.floor(body.setExpiryInDays) * 24 * 60 * 60 * 1000,
      );
      if (isTrial) {
        nextTrialEndsAt = targetExpiry;
      } else {
        nextPeriodStart = new Date();
        nextPeriodEnd = targetExpiry;
      }
    } else if (body.extendDays && Number(body.extendDays) > 0) {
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

    const nextWaQuota =
      body.waQuotaMonthly !== undefined
        ? Number(body.waQuotaMonthly)
        : preset.waQuotaMonthly;
    const nextMaxStaff =
      body.maxStaffCount !== undefined
        ? Number(body.maxStaffCount)
        : preset.maxStaffCount;

    const nextSubStatus = body.subscriptionStatus
      ? String(body.subscriptionStatus).trim().toUpperCase()
      : isTrial
        ? 'TRIALING'
        : 'ACTIVE';
    const nextTenantStatus =
      nextSubStatus === 'SUSPENDED'
        ? 'SUSPENDED'
        : nextSubStatus === 'EXPIRED'
          ? 'EXPIRED'
          : isTrial
            ? 'TRIAL'
            : 'ACTIVE';

    let updated: any;
    try {
      updated = await this.prisma.tenant.update({
        where: { id },
        data: {
          planTier: nextTier,
          subscriptionStatus: nextSubStatus,
          billingCycle: nextCycle,
          trialEndsAt: nextTrialEndsAt,
          currentPeriodStart: nextPeriodStart,
          currentPeriodEnd: nextPeriodEnd,
          waQuotaMonthly: nextWaQuota,
          maxStaffCount: nextMaxStaff,
          status: nextTenantStatus,
        } as any,
      });
    } catch (err: any) {
      if (!isMissingColumnError(err)) throw err;
      updated = await this.prisma.tenant.update({
        where: { id },
        data: {
          planTier: nextTier,
          waQuotaMonthly: nextWaQuota,
          status: nextTenantStatus,
        } as any,
        select: {
          id: true,
          name: true,
          storeCode: true,
          upiVpa: true,
          planTier: true,
          waQuotaMonthly: true,
          waUsedCurrent: true,
          waAddonRemaining: true,
          status: true,
        } as any,
      });
    }

    if (!isTrial && nextPeriodStart && nextPeriodEnd && body.extendDays) {
      const amount = nextCycle === 'ANNUAL' ? preset.annualPrice : preset.monthlyPrice;
      await (this.prisma as any).subscriptionPayment
        ?.create?.({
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
        })
        .catch(() => null);
    }

    runtimeCache.invalidateTenant(id);
    runtimeCache.invalidatePrefix('public:stores');
    runtimeCache.invalidatePrefix('public:pickup');
    const quota = computeTenantQuotaSummary(updated);
    return {
      ...updated,
      totalQuota: quota.totalQuota,
      remainingQuota: quota.remainingQuota,
      quota,
      ...(typeof body.setExpiryInDays === 'number'
        ? { _temporaryTestExpiryAppliedInDays: body.setExpiryInDays }
        : {}),
    };
  }

  private normalizeServicePincodes(
    raw?: string[] | string,
    primaryPincode?: string,
  ): string[] {
    const tokens: string[] = [];
    if (primaryPincode) {
      tokens.push(...String(primaryPincode).split(/[\s,;]+/));
    }
    if (Array.isArray(raw)) {
      for (const item of raw) {
        tokens.push(...String(item || '').split(/[\s,;]+/));
      }
    } else if (typeof raw === 'string') {
      tokens.push(...raw.split(/[\s,;]+/));
    }
    const seen = new Set<string>();
    const result: string[] = [];
    for (const token of tokens) {
      const clean = token.replace(/\D/g, '');
      if (clean.length === 6 && !seen.has(clean)) {
        seen.add(clean);
        result.push(clean);
      }
    }
    return result;
  }

  @Patch('tenants/:id')
  async updateTenant(
    @Req() req: any,
    @Headers('authorization') authHeader: string | undefined,
    @Param('id') id: string,
    @Body()
    body: {
      waQuotaMonthly?: number;
      name?: string;
      upiId?: string;
      upiVpa?: string;
      address?: string;
      pincode?: string;
      servicePincodes?: string[] | string;
      pickupEnabled?: boolean;
    },
  ) {
    this.requireSuperAdmin(req, authHeader);
    const nextUpi = body.upiVpa !== undefined ? body.upiVpa : body.upiId;
    const hasPincodePatch =
      body.servicePincodes !== undefined || body.pincode !== undefined;
    const data = {
      ...(body.waQuotaMonthly !== undefined ? { waQuotaMonthly: Number(body.waQuotaMonthly) } : {}),
      ...(body.name?.trim() ? { name: body.name.trim() } : {}),
      ...(nextUpi !== undefined ? { upiVpa: nextUpi.trim() || null } : {}),
      ...(body.address !== undefined ? { address: body.address.trim() || null } : {}),
      ...(hasPincodePatch
        ? {
            servicePincodes: this.normalizeServicePincodes(
              body.servicePincodes,
              body.pincode,
            ),
          }
        : {}),
      ...(body.pickupEnabled !== undefined
        ? { pickupEnabled: Boolean(body.pickupEnabled) }
        : {}),
    } as any;

    let updatedTenant: any;
    try {
      updatedTenant = await this.prisma.tenant.update({
        where: { id },
        data,
      });
    } catch (err: any) {
      if (!isMissingColumnError(err)) throw err;
      updatedTenant = await this.prisma.tenant.update({
        where: { id },
        data,
        select: {
          id: true,
          name: true,
          storeCode: true,
          upiVpa: true,
          planTier: true,
          waQuotaMonthly: true,
          waUsedCurrent: true,
          waAddonRemaining: true,
          status: true,
        } as any,
      });
    }

    runtimeCache.invalidateTenant(id);
    runtimeCache.invalidatePrefix('public:stores');
    runtimeCache.invalidatePrefix('public:pickup');
    const quota = computeTenantQuotaSummary(updatedTenant);
    return {
      ...updatedTenant,
      totalQuota: quota.totalQuota,
      remainingQuota: quota.remainingQuota,
      quota,
    };
  }

  @Patch('users/:userId')
  async updateStoreOwner(
    @Req() req: any,
    @Headers('authorization') authHeader: string | undefined,
    @Param('userId') userId: string,
    @Body()
    body: { name?: string; phone?: string; username?: string | null; isActive?: boolean },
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
    if (body.username !== undefined) {
      const normalizedUser = normalizeUsername(body.username);
      if (normalizedUser) {
        try {
          const conflict = await (this.prisma.user as any).findFirst({
            where: { username: normalizedUser, id: { not: user.id } },
          });
          if (conflict) {
            throw new BadRequestException('Another account already uses this username.');
          }
        } catch (err: any) {
          if (!isMissingColumnError(err)) throw err;
        }
      }
      patch.username = normalizedUser;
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

    let updatedUser: any;
    try {
      updatedUser = await this.prisma.user.update({
        where: { id: userId },
        data: patch,
        select: {
          id: true,
          name: true,
          phone: true,
          username: true,
          role: true,
          isActive: true,
          tenantId: true,
        } as any,
      });
    } catch (err: any) {
      if (!isMissingColumnError(err)) throw err;
      const { username: _ignored, ...fallbackPatch } = patch;
      updatedUser = await this.prisma.user.update({
        where: { id: userId },
        data: fallbackPatch,
        select: {
          id: true,
          name: true,
          phone: true,
          role: true,
          isActive: true,
          tenantId: true,
        },
      });
    }

    // Keep store tenant contact phone and suspension state in sync when modifying a Store Owner
    if (user.role === 'OWNER' && user.tenantId) {
      const tenantSync: any = {};
      if (patch.phone) {
        tenantSync.phone = patch.phone;
      }
      if (body.isActive !== undefined) {
        const tenantRow = await this.prisma.tenant
          .findUnique({
            where: { id: user.tenantId },
            select: { planTier: true },
          })
          .catch(() => null);
        const isTrial =
          String(tenantRow?.planTier || 'TRIAL').toUpperCase() === 'TRIAL';
        if (patch.isActive === false) {
          tenantSync.status = 'SUSPENDED';
          tenantSync.subscriptionStatus = 'SUSPENDED';
        } else {
          tenantSync.status = isTrial ? 'TRIAL' : 'ACTIVE';
          tenantSync.subscriptionStatus = isTrial ? 'TRIALING' : 'ACTIVE';
        }
      }
      if (Object.keys(tenantSync).length > 0) {
        await this.prisma.tenant
          .update({
            where: { id: user.tenantId },
            data: tenantSync,
          })
          .catch(() => null);
        runtimeCache.invalidateTenant(user.tenantId);
        runtimeCache.invalidatePrefix('public:stores');
        runtimeCache.invalidatePrefix('public:pickup');
      }
    }

    return updatedUser;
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

  @Delete('users/:userId')
  async deleteStoreOwner(
    @Req() req: any,
    @Headers('authorization') authHeader: string | undefined,
    @Param('userId') userId: string,
  ) {
    const claims = this.requireSuperAdmin(req, authHeader);
    if (claims.sub === userId) {
      throw new BadRequestException('You cannot delete your own Super Admin account.');
    }

    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: { tenant: true },
    });
    if (!user) throw new NotFoundException('Store owner not found.');
    if (user.role === 'SUPER_ADMIN') {
      throw new ForbiddenException('Super Admin accounts cannot be deleted here.');
    }

    const tenantId = user.tenantId;

    await this.prisma.$transaction(async (tx: any) => {
      if (tenantId) {
        // Delete child records bottom-up cleanly (never swallow errors inside a Postgres transaction)
        if (tx.customerFeedback?.deleteMany) {
          await tx.customerFeedback.deleteMany({ where: { tenantId } });
        }
        if (tx.webhookEvent?.deleteMany) {
          await tx.webhookEvent.deleteMany({ where: { tenantId } });
        }
        if (tx.deliveryTask?.deleteMany) {
          await tx.deliveryTask.deleteMany({ where: { tenantId } });
        }
        if (tx.pickupInquiry?.deleteMany) {
          await tx.pickupInquiry.deleteMany({ where: { tenantId } });
        }
        if (tx.orderItem?.deleteMany) {
          await tx.orderItem.deleteMany({
            where: {
              OR: [{ order: { tenantId } }, { service: { tenantId } }],
            },
          });
        }
        if (tx.order?.deleteMany) {
          await tx.order.deleteMany({ where: { tenantId } });
        }
        if (tx.storeServiceRate?.deleteMany) {
          await tx.storeServiceRate.deleteMany({ where: { tenantId } });
        }
        if (tx.storeServiceSetting?.deleteMany) {
          await tx.storeServiceSetting.deleteMany({ where: { tenantId } });
        }
        if (tx.storeGarmentSetting?.deleteMany) {
          await tx.storeGarmentSetting.deleteMany({ where: { tenantId } });
        }
        if (tx.service?.deleteMany) {
          await tx.service.deleteMany({ where: { tenantId } });
        }
        if (tx.customer?.deleteMany) {
          await tx.customer.deleteMany({ where: { tenantId } });
        }
        if (tx.whatsAppLog?.deleteMany) {
          await tx.whatsAppLog.deleteMany({ where: { tenantId } });
        }
        if (tx.waTopupOrder?.deleteMany) {
          await tx.waTopupOrder.deleteMany({ where: { tenantId } });
        }
        if (tx.mediaAsset?.deleteMany) {
          await tx.mediaAsset.deleteMany({ where: { tenantId } });
        }
        if (tx.subscriptionPayment?.deleteMany) {
          await tx.subscriptionPayment.deleteMany({ where: { tenantId } });
        }
        await tx.tenant.delete({ where: { id: tenantId } });
      } else {
        await tx.user.delete({ where: { id: user.id } });
      }
    });

    if (tenantId) {
      runtimeCache.invalidateTenant(tenantId);
      runtimeCache.invalidatePrefix('public:stores');
      runtimeCache.invalidatePrefix('public:pickup');
    }

    return {
      deleted: true,
      userId: user.id,
      tenantId,
      storeName: user.tenant?.name || null,
    };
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

    const siteVisit = this.siteVisitModel;
    if (!siteVisit) {
      return {
        summary: {
          totalVisits: 0,
          uniqueVisitors: 0,
          uniqueIps: 0,
          liveActiveNow: 0,
          avgDurationSeconds: 0,
          fullScrollCount: 0,
          fullScrollRatePct: 0,
          deviceBreakdown: { Mobile: 0, Tablet: 0, Desktop: 0 },
          topPages: [],
        },
        visits: [],
      };
    }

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
    const allWindowRows = await siteVisit.findMany({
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

    const visits = await siteVisit.findMany({
      where: listWhere,
      orderBy: { lastSeenAt: 'desc' },
      take,
      select: {
        id: true,
        visitKey: true,
        visitorId: true,
        ipAddress: true,
        locationLabel: true,
        locationUrl: true,
        latitude: true,
        longitude: true,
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
    const siteVisit = this.siteVisitModel;
    if (!siteVisit) {
      return { deleted: 0 };
    }

    const days = Number(olderThanDaysRaw);
    if (Number.isFinite(days) && days > 0) {
      const cutoff = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
      const res = await siteVisit.deleteMany({
        where: { lastSeenAt: { lt: cutoff } },
      });
      return { deleted: res.count };
    }
    const res = await siteVisit.deleteMany({});
    return { deleted: res.count };
  }
}