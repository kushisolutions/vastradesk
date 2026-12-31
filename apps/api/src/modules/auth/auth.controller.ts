import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Body,
  Param,
  Req,
  Res,
  Headers,
  BadRequestException,
  UnauthorizedException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import {
  createHash,
  createHmac,
  randomBytes,
  randomUUID,
  scryptSync,
  timingSafeEqual,
} from 'crypto';
import { PrismaService } from '../../common/prisma/prisma.service';
import { runtimeCache } from '../../common/cache/runtime-cache';
import { hasActiveProSubscription } from '../../common/billing/entitlements.util';
import {
  getJwtSecret,
  verifyRequestSession,
  buildSessionCookie,
  buildClearSessionCookie,
} from '../../common/auth/session.util';
import {
  DELIVERY_PARTNER_USERNAME_PREFIX,
  isDeliveryPartnerUser,
} from '../../common/auth/rider-stop-token.util';

const ACTIVATION_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const ACTIVATION_TTL_MS = 24 * 60 * 60 * 1000;
const MAX_ACTIVATION_ATTEMPTS = 5;

let bcryptLib: any = null;
try {
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  bcryptLib = require('bcryptjs');
} catch {
  bcryptLib = null;
}

// In-memory revoked token IDs (jti); back with DB/Redis in multi-instance production
const revokedTokenIds = new Map<string, number>();
const MAX_REVOKED_JTIS = 20_000;
const REVOKE_PRUNE_THRESHOLD = 256;

function recordRevokedJti(jti?: string, expSec?: number) {
  if (!jti) return;
  const nowSec = Math.floor(Date.now() / 1000);
  // Prune expired entries once map grows past threshold or reaches cap
  if (revokedTokenIds.size >= REVOKE_PRUNE_THRESHOLD) {
    for (const [key, exp] of revokedTokenIds.entries()) {
      if (exp <= nowSec) revokedTokenIds.delete(key);
    }
  }
  while (revokedTokenIds.size >= MAX_REVOKED_JTIS) {
    const oldestKey = revokedTokenIds.keys().next().value;
    if (oldestKey === undefined) break;
    revokedTokenIds.delete(oldestKey);
  }
  revokedTokenIds.delete(jti);
  revokedTokenIds.set(jti, expSec || nowSec + 7 * 24 * 60 * 60);
}

export function isJtiRevoked(jti?: string): boolean {
  if (!jti) return false;
  const exp = revokedTokenIds.get(jti);
  if (!exp) return false;
  if (exp <= Math.floor(Date.now() / 1000)) {
    revokedTokenIds.delete(jti);
    return false;
  }
  return true;
}

function hashPassword(plain: string): string {
  if (bcryptLib) return bcryptLib.hashSync(plain, 10);
  const salt = randomBytes(16).toString('hex');
  return `scrypt:${salt}:${scryptSync(plain, salt, 64).toString('hex')}`;
}

function verifyPassword(plain: string, storedHash: string): boolean {
  if (!plain || !storedHash) return false;
  if (storedHash.startsWith('scrypt:')) {
    const parts = storedHash.split(':');
    if (parts.length !== 3) return false;
    const [, salt, expectedHex] = parts;
    const actualBuf = scryptSync(plain, salt, 64);
    const expectedBuf = Buffer.from(expectedHex, 'hex');
    if (actualBuf.length !== expectedBuf.length) return false;
    return timingSafeEqual(actualBuf, expectedBuf);
  }
  if (bcryptLib) {
    try {
      return bcryptLib.compareSync(plain, storedHash);
    } catch {
      return false;
    }
  }
  return false;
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

function verifyActivationCodeHash(plainCode: string, storedHash?: string | null): boolean {
  if (!plainCode || !storedHash) return false;
  const computedHex = hashActivationCode(plainCode);
  const actualBuf = Buffer.from(computedHex, 'utf8');
  const expectedBuf = Buffer.from(storedHash, 'utf8');
  if (actualBuf.length !== expectedBuf.length) return false;
  return timingSafeEqual(actualBuf, expectedBuf);
}

function signHs256Token(
  payload: Record<string, any>,
  secret: string,
  ttlSeconds = 7 * 24 * 60 * 60,
): string {
  const header = { alg: 'HS256', typ: 'JWT' };
  const nowSec = Math.floor(Date.now() / 1000);
  const expSec = nowSec + ttlSeconds;
  const fullPayload = {
    ...payload,
    jti: payload.jti || randomUUID(),
    iat: nowSec,
    exp: expSec,
  };
  const headerB64 = Buffer.from(JSON.stringify(header)).toString('base64url');
  const payloadB64 = Buffer.from(JSON.stringify(fullPayload)).toString('base64url');
  const sig = createHmac('sha256', secret)
    .update(`${headerB64}.${payloadB64}`)
    .digest('base64url');
  return `${headerB64}.${payloadB64}.${sig}`;
}

function normalizePhone(raw: string): string {
  const digits = (raw || '').replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('91')) return digits.slice(2);
  if (digits.length === 11 && digits.startsWith('0')) return digits.slice(1);
  return digits;
}

function normalizeUsername(raw?: string | null): string {
  return String(raw || '').trim().toLowerCase();
}

function isMissingColumnError(err: any): boolean {
  const code = String(err?.code || err?.meta?.code || '');
  const msg = String(err?.message || '');
  return code === 'P2022' || msg.includes('42703') || /column .* does not exist/i.test(msg);
}

@Controller(['auth', 'api/v1/auth'])
export class AuthController {
  constructor(private readonly prisma: PrismaService) {}

  private async findUserWithTenant(where: any): Promise<any> {
    try {
      return await this.prisma.user.findFirst({
        where,
        include: { tenant: true },
      });
    } catch (err: any) {
      if (!isMissingColumnError(err)) throw err;
      const safeWhere = { ...where };
      if (Array.isArray(safeWhere.OR)) {
        safeWhere.OR = safeWhere.OR.filter((entry: any) => !('username' in entry));
        if (safeWhere.OR.length === 0) {
          delete safeWhere.OR;
        }
      }
      return this.prisma.user.findFirst({
        where: safeWhere,
        select: {
          id: true,
          name: true,
          phone: true,
          role: true,
          passwordHash: true,
          isActive: true,
          tenantId: true,
          createdAt: true,
          tenant: {
            select: {
              id: true,
              name: true,
              storeCode: true,
              upiVpa: true,
              phone: true,
              address: true,
              planTier: true,
              waQuotaMonthly: true,
              waUsedCurrent: true,
              waAddonRemaining: true,
              status: true,
            },
          },
        } as any,
      });
    }
  }

  private async findUserByIdWithTenant(id: string): Promise<any> {
    try {
      return await this.prisma.user.findUnique({
        where: { id },
        include: { tenant: true },
      });
    } catch (err: any) {
      if (!isMissingColumnError(err)) throw err;
      return this.prisma.user.findUnique({
        where: { id },
        select: {
          id: true,
          name: true,
          phone: true,
          role: true,
          passwordHash: true,
          isActive: true,
          tenantId: true,
          createdAt: true,
          tenant: {
            select: {
              id: true,
              name: true,
              storeCode: true,
              upiVpa: true,
              phone: true,
              address: true,
              planTier: true,
              waQuotaMonthly: true,
              waUsedCurrent: true,
              waAddonRemaining: true,
              status: true,
            },
          },
        } as any,
      });
    }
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
    let errorMessage: string | null = null;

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
        } else {
          errorMessage =
            json?.error?.error_data?.details ||
            json?.error?.message ||
            `HTTP ${resp.status}`;
        }
      } catch (err: any) {
        errorMessage = err?.message || 'WhatsApp dispatch failed';
      }
    } else {
      status = 'SENT';
      providerMessageId = 'LOCAL_DEV_DISPATCH';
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

  private async syncTenantSubscriptionState(tenant: any): Promise<any> {
    if (!tenant) return null;
    const nowMs = Date.now();
    const rawTier = String(tenant.planTier || 'TRIAL').toUpperCase();
    const rawSub = String(tenant.subscriptionStatus || '').toUpperCase();
    const tier = rawSub === 'TRIALING' || !rawTier ? 'TRIAL' : rawTier;
    const subStatus =
      rawSub === 'TRIALING'
        ? 'ACTIVE'
        : rawSub ||
          (tenant.status === 'SUSPENDED' || tenant.status === 'EXPIRED'
            ? tenant.status
            : 'ACTIVE');

    let shouldExpire = false;
    if (tier === 'TRIAL' && tenant.trialEndsAt) {
      const trialEndMs = new Date(tenant.trialEndsAt).getTime();
      if (!Number.isNaN(trialEndMs) && nowMs > trialEndMs && subStatus !== 'EXPIRED') {
        shouldExpire = true;
      }
    } else if (subStatus === 'ACTIVE' && tenant.currentPeriodEnd) {
      const periodEndMs = new Date(tenant.currentPeriodEnd).getTime();
      if (!Number.isNaN(periodEndMs) && nowMs > periodEndMs) {
        shouldExpire = true;
      }
    }

    if (!shouldExpire) return tenant;

    try {
      return await this.prisma.tenant.update({
        where: { id: tenant.id },
        data: { subscriptionStatus: 'EXPIRED', status: 'EXPIRED' } as any,
      });
    } catch (err: any) {
      if (!isMissingColumnError(err)) throw err;
      return this.prisma.tenant.update({
        where: { id: tenant.id },
        data: { status: 'EXPIRED' } as any,
      });
    }
  }

  private serializeUser(user: any) {
    const isDeliveryPartner = isDeliveryPartnerUser(user);
    return {
      id: user.id,
      name: user.name,
      phone: user.phone,
      username: user.username || null,
      role: user.role,
      staffType:
        user.role === 'STAFF'
          ? isDeliveryPartner
            ? 'DELIVERY_PARTNER'
            : 'COUNTER_STAFF'
          : user.role,
      isDeliveryPartner,
      tenantId: user.tenantId,
      isActive: user.isActive,
      mustChangePassword: Boolean(user.mustChangePassword),
      activationDeliveryStatus: user.activationDeliveryStatus || 'NOT_REQUIRED',
    };
  }

  private serializeTenant(tenant: any) {
    if (!tenant) return null;
    const rawTier = String(tenant.planTier || 'TRIAL').toUpperCase();
    const rawSub = String(tenant.subscriptionStatus || '').toUpperCase();
    const tier = rawSub === 'TRIALING' || !rawTier ? 'TRIAL' : rawTier;
    const normalizedSubStatus =
      rawSub === 'TRIALING'
        ? 'ACTIVE'
        : rawSub ||
          (tenant.status === 'SUSPENDED' || tenant.status === 'EXPIRED'
            ? tenant.status
            : 'ACTIVE');

    const waQuotaMonthly = Number(tenant.waQuotaMonthly ?? (tier === 'TRIAL' ? 150 : 800));
    const waUsedCurrent = Math.max(0, Number(tenant.waUsedCurrent ?? 0));
    const waAddonRemaining = Math.max(0, Number(tenant.waAddonRemaining ?? 0));
    const totalQuota = waQuotaMonthly + waAddonRemaining;
    const remainingQuota = Math.max(0, totalQuota - waUsedCurrent);

    return {
      id: tenant.id,
      name: tenant.name,
      storeCode: tenant.storeCode,
      upiId: tenant.upiVpa || tenant.upiId || '',
      phone: tenant.phone || '',
      address: tenant.address || '',
      gstEnabled: Boolean(tenant.gstEnabled),
      gstin: tenant.gstin || '',
      gstRate: Number(tenant.gstRate ?? 18),
      gstInclusive: Boolean(tenant.gstInclusive),
      expressFee: Number(tenant.expressFee ?? 40),
      dailyDeliverySlotLimit: Math.max(0, Number(tenant.dailyDeliverySlotLimit ?? 0)),
      dailyExpressSlotLimit: Math.max(0, Number(tenant.dailyExpressSlotLimit ?? 0)),
      planTier: tier,
      subscriptionStatus: normalizedSubStatus,
      billingCycle: tenant.billingCycle || 'MONTHLY',
      trialEndsAt: tenant.trialEndsAt || null,
      currentPeriodStart: tenant.currentPeriodStart || null,
      currentPeriodEnd: tenant.currentPeriodEnd || null,
      maxStaffCount:
        tenant.maxStaffCount ?? (tier === 'PRO' ? 999 : tier === 'GROWTH' ? 5 : 1),
      waQuotaMonthly,
      waUsedCurrent,
      waAddonRemaining,
      totalQuota,
      remainingQuota,
      isFeedbackEnabled: hasActiveProSubscription(tenant),
    };
  }

  private issueTokenForUser(
    user: any,
    overrides?: { tenantId?: string | null; role?: string; scope?: string; ttlSeconds?: number },
  ) {
    const effectiveTenantId =
      overrides?.tenantId !== undefined ? overrides.tenantId : user.tenantId;
    const effectiveRole = overrides?.role || user.role;
    const isDeliveryPartner = isDeliveryPartnerUser(user);
    return signHs256Token(
      {
        sub: user.id,
        jti: randomUUID(),
        role: effectiveRole,
        baseRole: user.role,
        ...(isDeliveryPartner ? { staffType: 'DELIVERY_PARTNER' } : {}),
        tenantId: effectiveTenantId,
        ...(overrides?.scope ? { scope: overrides.scope } : {}),
      },
      getJwtSecret(),
      overrides?.ttlSeconds,
    );
  }

  private setSessionCookie(res: any, req: any, token: string) {
    res?.setHeader?.('Set-Cookie', buildSessionCookie(token, req));
  }

  private assertActiveClaims(req: any, authHeader?: string) {
    const claims: any = verifyRequestSession(req, authHeader);
    if (claims?.jti && isJtiRevoked(claims.jti)) {
      throw new UnauthorizedException('Session has been signed out. Please sign in again.');
    }
    if (claims?.scope === 'ACTIVATION_ONLY') {
      throw new ForbiddenException(
        'Password change and 8-character WhatsApp activation code verification required.',
      );
    }
    return claims;
  }

  @Post('login')
  async login(
    @Body()
    body: {
      username?: string;
      identifier?: string;
      phone?: string;
      mobile?: string;
      password?: string;
    },
    @Req() req: any,
    @Res({ passthrough: true }) res: any,
  ) {
    const rawLoginId = String(
      body.username || body.identifier || body.phone || body.mobile || '',
    ).trim();
    const cleanedUsername = normalizeUsername(rawLoginId);
    const cleanedPhone = normalizePhone(rawLoginId);
    const password = (body.password || '').trim();

    if (!rawLoginId || !password) {
      throw new BadRequestException(
        'Please enter your username/mobile number and password.',
      );
    }

    const orFilters: any[] = [];
    if (cleanedUsername) {
      orFilters.push({ username: cleanedUsername });
    }
    if (cleanedPhone.length >= 10) {
      orFilters.push({ phone: cleanedPhone });
    }

    const user: any = await this.findUserWithTenant(
      orFilters.length > 0 ? { OR: orFilters } : { phone: cleanedPhone },
    );

    if (!user || !verifyPassword(password, user.passwordHash)) {
      throw new UnauthorizedException('Invalid credentials.');
    }

    if (!user.isActive) {
      throw new UnauthorizedException('Your account has been deactivated. Contact support.');
    }

    const syncedTenant = await this.syncTenantSubscriptionState(user.tenant);

    // Force password change + 8-char WhatsApp activation code if required
    if (user.mustChangePassword) {
      const activationToken = this.issueTokenForUser(user, {
        scope: 'ACTIVATION_ONLY',
        ttlSeconds: 30 * 60,
      });
      this.setSessionCookie(res, req, activationToken);

      return {
        requiresPasswordChange: true,
        activationToken,
        phone: user.phone,
        username: user.username || null,
        activationDeliveryStatus: user.activationDeliveryStatus || 'QUEUED',
        user: this.serializeUser(user),
        tenant: this.serializeTenant(syncedTenant),
      };
    }

    const token = this.issueTokenForUser(user);
    this.setSessionCookie(res, req, token);

    return {
      requiresPasswordChange: false,
      token,
      user: this.serializeUser(user),
      tenant: this.serializeTenant(syncedTenant),
    };
  }

  @Post('activate-account')
  async activateAccount(
    @Body()
    body: {
      activationToken?: string;
      username?: string;
      phone?: string;
      mobile?: string;
      activationCode?: string;
      code?: string;
      newPassword?: string;
    },
    @Req() req: any,
    @Res({ passthrough: true }) res: any,
    @Headers('authorization') authHeader?: string,
  ) {
    const code = String(body.activationCode || body.code || '')
      .trim()
      .toUpperCase();
    const newPassword = (body.newPassword || '').trim();

    if (!code || code.length !== 8) {
      throw new BadRequestException(
        'Please enter the 8-character alphanumeric activation code sent on WhatsApp.',
      );
    }
    if (!newPassword || newPassword.length < 6) {
      throw new BadRequestException('New password must be at least 6 characters.');
    }

    let user: any = null;
    let claims: any = null;

    const bearerOrToken =
      body.activationToken ||
      (authHeader && authHeader.startsWith('Bearer ')
        ? authHeader.slice(7).trim()
        : undefined);

    if (bearerOrToken) {
      try {
        claims = verifyRequestSession(req, `Bearer ${bearerOrToken}`);
        if (claims?.jti && isJtiRevoked(claims.jti)) {
          throw new UnauthorizedException('Activation session expired. Please log in again.');
        }
        if (claims?.sub) {
          user = await this.findUserByIdWithTenant(claims.sub);
        }
      } catch {
        // Fallback to lookup by phone/username if provided
      }
    }

    if (!user) {
      const cleanedUsername = normalizeUsername(body.username);
      const cleanedPhone = normalizePhone(body.phone || body.mobile || '');
      const orFilters: any[] = [];
      if (cleanedUsername) orFilters.push({ username: cleanedUsername });
      if (cleanedPhone.length >= 10) orFilters.push({ phone: cleanedPhone });

      if (orFilters.length === 0) {
        throw new UnauthorizedException(
          'Activation session missing. Please log in with your username and default password first.',
        );
      }

      user = await this.findUserWithTenant({ OR: orFilters });
    }

    if (!user || !user.isActive) {
      throw new UnauthorizedException('Account not found or inactive.');
    }

    if (!user.mustChangePassword) {
      throw new BadRequestException('This account is already activated. Please sign in normally.');
    }

    const attempts = Number(user.activationAttempts || 0);
    if (attempts >= MAX_ACTIVATION_ATTEMPTS) {
      throw new ForbiddenException(
        'Too many invalid code attempts. Ask Super Admin to resend a new 8-character WhatsApp code.',
      );
    }

    if (!user.activationCodeHash || !user.activationCodeExpiresAt) {
      throw new BadRequestException(
        'No active 8-character code found. Ask Super Admin to resend the code on WhatsApp.',
      );
    }

    if (Date.now() > new Date(user.activationCodeExpiresAt).getTime()) {
      throw new BadRequestException(
        'This 8-character activation code has expired. Ask Super Admin to resend a new code.',
      );
    }

    const isCodeValid = verifyActivationCodeHash(code, user.activationCodeHash);
    if (!isCodeValid) {
      const nextAttempts = attempts + 1;
      await (this.prisma.user as any)
        ?.update?.({
          where: { id: user.id },
          data: { activationAttempts: nextAttempts },
        })
        .catch(() => null);
      const remaining = Math.max(0, MAX_ACTIVATION_ATTEMPTS - nextAttempts);
      throw new BadRequestException(
        remaining > 0
          ? `Invalid 8-character WhatsApp code. ${remaining} attempt(s) remaining.`
          : 'Too many invalid code attempts. Ask Super Admin to resend a new code.',
      );
    }

    let updatedUser: any;
    try {
      updatedUser = await (this.prisma.user as any).update({
        where: { id: user.id },
        data: {
          passwordHash: hashPassword(newPassword),
          mustChangePassword: false,
          activationCodeHash: null,
          activationCodeExpiresAt: null,
          activationAttempts: 0,
        },
        include: { tenant: true },
      });
    } catch (err: any) {
      if (!isMissingColumnError(err)) throw err;
      updatedUser = await this.prisma.user.update({
        where: { id: user.id },
        data: { passwordHash: hashPassword(newPassword) },
        include: { tenant: true },
      });
    }

    if (claims?.jti) {
      recordRevokedJti(claims.jti, claims.exp);
    }

    const syncedTenant = await this.syncTenantSubscriptionState(updatedUser.tenant);
    const fullToken = this.issueTokenForUser(updatedUser);
    this.setSessionCookie(res, req, fullToken);
    runtimeCache.invalidatePrefix(`auth:me:${updatedUser.id}:`);

    return {
      success: true,
      token: fullToken,
      user: this.serializeUser(updatedUser),
      tenant: this.serializeTenant(syncedTenant),
    };
  }

  @Post('request-activation-resend')
  async requestActivationResend(
    @Body()
    body: {
      activationToken?: string;
      username?: string;
      phone?: string;
      mobile?: string;
    },
    @Req() req: any,
    @Headers('authorization') authHeader?: string,
  ) {
    let user: any = null;
    const bearerOrToken =
      body.activationToken ||
      (authHeader && authHeader.startsWith('Bearer ')
        ? authHeader.slice(7).trim()
        : undefined);

    if (bearerOrToken) {
      try {
        const claims: any = verifyRequestSession(req, `Bearer ${bearerOrToken}`);
        if (claims?.sub) {
          user = await this.findUserByIdWithTenant(claims.sub);
        }
      } catch {
        // Fallback lookup below
      }
    }

    if (!user) {
      const cleanedUsername = normalizeUsername(body.username);
      const cleanedPhone = normalizePhone(body.phone || body.mobile || '');
      const orFilters: any[] = [];
      if (cleanedUsername) orFilters.push({ username: cleanedUsername });
      if (cleanedPhone.length >= 10) orFilters.push({ phone: cleanedPhone });

      if (orFilters.length > 0) {
        user = await this.findUserWithTenant({ OR: orFilters });
      }
    }

    if (!user || !user.isActive) {
      throw new NotFoundException('Account not found.');
    }

    const nextCode = generateEightCharCode();
    const nextHash = hashActivationCode(nextCode);
    const nextExpiry = new Date(Date.now() + ACTIVATION_TTL_MS);

    const deliveryStatus = await this.dispatchActivationWhatsApp({
      phone: user.phone,
      ownerName: user.name,
      storeName: user.tenant?.name || 'VastraDesk Store',
      code: nextCode,
      tenantId: user.tenantId,
    });

    await (this.prisma.user as any)
      ?.update?.({
        where: { id: user.id },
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
      activationDeliveryStatus: deliveryStatus,
      expiresAt: nextExpiry.toISOString(),
    };
  }

  @Post('logout')
  async logout(
    @Req() req: any,
    @Res({ passthrough: true }) res: any,
    @Headers('authorization') authHeader?: string,
  ) {
    try {
      const claims: any = verifyRequestSession(req, authHeader);
      recordRevokedJti(claims?.jti, claims?.exp);
    } catch {
      // Even if expired/unreadable, still emit cookie-clearing headers
    }

    res?.setHeader?.('Set-Cookie', buildClearSessionCookie(req));
    return { success: true };
  }

  @Post('switch-store/:tenantId')
  async switchStore(
    @Param('tenantId') tenantId: string,
    @Req() req: any,
    @Res({ passthrough: true }) res: any,
    @Headers('authorization') authHeader?: string,
  ) {
    const claims = this.assertActiveClaims(req, authHeader);
    const actor = await this.prisma.user.findUnique({ where: { id: claims.sub } });
    if (!actor || !actor.isActive) {
      throw new UnauthorizedException('Please sign in to continue.');
    }

    const baseRole = String(actor.role || '').toUpperCase();
    if (baseRole !== 'SUPER_ADMIN') {
      throw new ForbiddenException('Only Platform Super-Admin can switch into store portals.');
    }

    const rawTenant = await this.prisma.tenant.findUnique({ where: { id: tenantId } });
    if (!rawTenant) {
      throw new NotFoundException('Target store not found.');
    }

    const targetTenant = await this.syncTenantSubscriptionState(rawTenant);
    recordRevokedJti(claims?.jti, claims?.exp);
    const token = this.issueTokenForUser(actor, {
      tenantId: targetTenant.id,
      role: 'SUPER_ADMIN',
    });
    this.setSessionCookie(res, req, token);

    return {
      user: { ...this.serializeUser(actor), tenantId: targetTenant.id },
      tenant: this.serializeTenant(targetTenant),
      isAdminPreview: true,
    };
  }

  @Post('exit-store')
  async exitStore(
    @Req() req: any,
    @Res({ passthrough: true }) res: any,
    @Headers('authorization') authHeader?: string,
  ) {
    const claims = this.assertActiveClaims(req, authHeader);
    const actor = await this.prisma.user.findUnique({ where: { id: claims.sub } });
    if (!actor || !actor.isActive) {
      throw new UnauthorizedException('Please sign in to continue.');
    }

    recordRevokedJti(claims?.jti, claims?.exp);
    const token = this.issueTokenForUser(actor, {
      tenantId: actor.tenantId ?? null,
      role: actor.role,
    });
    this.setSessionCookie(res, req, token);

    return {
      user: this.serializeUser(actor),
      tenant: null,
      isAdminPreview: false,
    };
  }

  @Get('me')
  async me(@Req() req: any, @Headers('authorization') authHeader?: string) {
    const claims = this.assertActiveClaims(req, authHeader);
    const cacheKey = `auth:me:${claims.sub}:${claims.tenantId ?? 'self'}`;
    return runtimeCache.getOrLoad(cacheKey, 20_000, async () => {
      const user = await this.findUserByIdWithTenant(claims.sub);

      if (!user || !user.isActive) {
        throw new UnauthorizedException('Session expired. Please sign in again.');
      }

      const activeTenantId =
        claims.tenantId !== undefined ? claims.tenantId : user.tenantId;
      const rawTenant =
        activeTenantId && activeTenantId !== user.tenantId
          ? await this.prisma.tenant.findUnique({ where: { id: activeTenantId } })
          : user.tenant;
      const activeTenant = await this.syncTenantSubscriptionState(rawTenant);

      const isAdminPreview =
        String(user.role || '').toUpperCase() === 'SUPER_ADMIN' &&
        Boolean(activeTenantId) &&
        activeTenantId !== user.tenantId;

      return {
        user: { ...this.serializeUser(user), tenantId: activeTenantId ?? null },
        tenant: this.serializeTenant(activeTenant),
        isAdminPreview,
      };
    });
  }

  @Patch('profile')
  async updateProfile(
    @Req() req: any,
    @Headers('authorization') authHeader: string | undefined,
    @Body()
    body: {
      name?: string;
      phone?: string;
      storeName?: string;
      upiId?: string;
      storePhone?: string;
      storeAddress?: string;
    },
  ) {
    const claims = this.assertActiveClaims(req, authHeader);
    const user = await this.findUserByIdWithTenant(claims.sub);
    if (!user) throw new NotFoundException('User account not found.');

    const userPatch: any = {};
    if (body.name !== undefined) {
      const trimmed = body.name.trim();
      if (!trimmed) throw new BadRequestException('Name cannot be empty.');
      userPatch.name = trimmed;
    }

    if (body.phone !== undefined) {
      const normalized = normalizePhone(body.phone);
      if (normalized.length < 10) {
        throw new BadRequestException('Please enter a valid 10-digit mobile number.');
      }
      const existing = await this.prisma.user.findFirst({
        where: { phone: normalized, id: { not: user.id } },
      });
      if (existing) {
        throw new BadRequestException('This mobile number is already registered with another account.');
      }
      userPatch.phone = normalized;
    }

    const updatedUser =
      Object.keys(userPatch).length > 0
        ? await this.prisma.user.update({ where: { id: user.id }, data: userPatch })
        : user;

    let updatedTenant = user.tenant;
    if (user.tenantId && user.role === 'OWNER') {
      const tenantPatch: any = {};
      if (body.storeName?.trim()) tenantPatch.name = body.storeName.trim();
      if (body.upiId !== undefined) tenantPatch.upiVpa = body.upiId.trim() || null;

      if (Object.keys(tenantPatch).length > 0) {
        updatedTenant = await this.prisma.tenant.update({
          where: { id: user.tenantId },
          data: tenantPatch,
        });
      }
    }

    runtimeCache.invalidatePrefix(`auth:me:${claims.sub}:`);
    if (user.tenantId) runtimeCache.invalidateTenant(user.tenantId);

    return {
      user: this.serializeUser(updatedUser),
      tenant: this.serializeTenant(updatedTenant),
    };
  }

  @Post('change-password')
  async changePassword(
    @Req() req: any,
    @Res({ passthrough: true }) res: any,
    @Headers('authorization') authHeader: string | undefined,
    @Body() body: { currentPassword?: string; newPassword?: string },
  ) {
    const claims = this.assertActiveClaims(req, authHeader);
    const currentPassword = (body.currentPassword || '').trim();
    const newPassword = (body.newPassword || '').trim();

    if (!currentPassword || !newPassword) {
      throw new BadRequestException('Both current password and new password are required.');
    }
    if (newPassword.length < 6) {
      throw new BadRequestException('New password must be at least 6 characters.');
    }

    const user = await this.findUserByIdWithTenant(claims.sub);
    if (!user || !verifyPassword(currentPassword, user.passwordHash)) {
      throw new UnauthorizedException('Current password is incorrect.');
    }

    try {
      await (this.prisma.user as any).update({
        where: { id: user.id },
        data: {
          passwordHash: hashPassword(newPassword),
          mustChangePassword: false,
          activationCodeHash: null,
          activationCodeExpiresAt: null,
          activationAttempts: 0,
        },
      });
    } catch (err: any) {
      if (!isMissingColumnError(err)) throw err;
      await this.prisma.user.update({
        where: { id: user.id },
        data: { passwordHash: hashPassword(newPassword) },
      });
    }

    recordRevokedJti(claims?.jti, claims?.exp);
    res?.setHeader?.('Set-Cookie', buildClearSessionCookie(req));

    return { success: true, message: 'Password updated successfully. Please sign in again.' };
  }

  @Post('forgot-lookup')
  async forgotLookup(
    @Body() body: { identifier?: string; phone?: string; mobile?: string },
  ) {
    const raw = String(body.identifier || body.phone || body.mobile || '').trim();
    if (!raw) {
      throw new BadRequestException(
        'Enter your registered 10-digit mobile number or full name.',
      );
    }

    const phone = normalizePhone(raw);
    const hasPhone = phone.length >= 10;

    const users = await this.prisma.user.findMany({
      where: hasPhone
        ? { phone }
        : {
            OR: [
              { name: { contains: raw, mode: 'insensitive' } },
              { username: { equals: normalizeUsername(raw), mode: 'insensitive' } },
            ],
          },
      include: { tenant: true },
      take: 5,
    });

    if (!users.length) {
      throw new NotFoundException('No account found with this mobile number or name.');
    }

    const accounts = users.map((u: any) => ({
      userId: u.id,
      name: u.name,
      phone: u.phone,
      role: u.role,
      storeName: u.tenant?.name || 'VastraDesk Platform',
      storeCode: u.tenant?.storeCode || 'ADMIN',
      accountStatus: u.isActive ? 'ACTIVE' : 'INACTIVE',
    }));

    const first = accounts[0];
    return {
      found: true,
      accounts,
      userId: first.userId,
      name: first.name,
      phone: first.phone,
      role: first.role,
      storeName: first.storeName,
      storeCode: first.storeCode,
      accountStatus: first.accountStatus,
    };
  }

  @Post('reset-password')
  async resetPassword(
    @Body()
    body: {
      userId?: string;
      phone?: string;
      mobile?: string;
      verificationCode?: string;
      newPassword?: string;
    },
  ) {
    const userId = String(body.userId || '').trim();
    const phone = normalizePhone(body.phone || body.mobile || '');
    const newPassword = (body.newPassword || '').trim();
    const verificationCode = String(body.verificationCode || '').trim();

    if (!userId && (!phone || phone.length < 10)) {
      throw new BadRequestException('Enter a valid 10-digit mobile number.');
    }
    if (!newPassword || newPassword.length < 6) {
      throw new BadRequestException('New password must be at least 6 characters.');
    }

    const user = userId
      ? await this.findUserByIdWithTenant(userId)
      : await this.findUserWithTenant({ phone });

    if (!user) {
      throw new NotFoundException('No account found with this mobile number.');
    }

    if (verificationCode) {
      const roleUpper = String(user.role || '').toUpperCase();
      if (roleUpper === 'SUPER_ADMIN') {
        const expectedRecoveryKey = String(
          process.env.SUPER_ADMIN_RECOVERY_KEY || '',
        ).trim();
        if (expectedRecoveryKey && verificationCode !== expectedRecoveryKey) {
          throw new BadRequestException('Invalid Super Admin Recovery Key.');
        }
      } else if (user.tenant?.storeCode) {
        if (
          verificationCode.toUpperCase() !==
          String(user.tenant.storeCode).trim().toUpperCase()
        ) {
          throw new BadRequestException('Store Code does not match this account.');
        }
      }
    }

    try {
      await (this.prisma.user as any).update({
        where: { id: user.id },
        data: {
          passwordHash: hashPassword(newPassword),
          mustChangePassword: false,
          activationCodeHash: null,
          activationCodeExpiresAt: null,
          activationAttempts: 0,
        },
      });
    } catch (err: any) {
      if (!isMissingColumnError(err)) throw err;
      await this.prisma.user.update({
        where: { id: user.id },
        data: { passwordHash: hashPassword(newPassword) },
      });
    }

    return { success: true, message: 'Password reset complete. You can sign in now.' };
  }

  @Get('team')
  async listTeam(@Req() req: any, @Headers('authorization') authHeader?: string) {
    const claims = this.assertActiveClaims(req, authHeader);
    if (!claims.tenantId) return [];

    const members = await this.prisma.user.findMany({
      where: { tenantId: claims.tenantId },
      select: {
        id: true,
        name: true,
        phone: true,
        username: true,
        role: true,
        isActive: true,
        createdAt: true,
      },
      orderBy: { createdAt: 'asc' },
    });

    return members.map((m) => {
      const isDeliveryPartner = isDeliveryPartnerUser(m);
      return {
        ...m,
        staffType:
          m.role === 'STAFF'
            ? isDeliveryPartner
              ? 'DELIVERY_PARTNER'
              : 'COUNTER_STAFF'
            : m.role,
        isDeliveryPartner,
      };
    });
  }

  @Post('team')
  async createStaff(
    @Req() req: any,
    @Headers('authorization') authHeader: string | undefined,
    @Body()
    body: {
      name?: string;
      phone?: string;
      password?: string;
      role?: string;
      staffType?: 'COUNTER_STAFF' | 'DELIVERY_PARTNER';
    },
  ) {
    const claims = this.assertActiveClaims(req, authHeader);
    if (claims.role !== 'OWNER' && claims.role !== 'SUPER_ADMIN') {
      throw new ForbiddenException('Only Store Owners can add team accounts.');
    }
    if (!claims.tenantId) {
      throw new BadRequestException('No store associated with this session.');
    }

    const name = (body.name || '').trim();
    const phone = normalizePhone(body.phone || '');
    const password = (body.password || '').trim();
    const requestedType = String(body.staffType || body.role || 'COUNTER_STAFF')
      .trim()
      .toUpperCase();
    const isDeliveryPartner =
      requestedType === 'DELIVERY_PARTNER' || requestedType === 'RIDER';

    if (!name || phone.length < 10 || password.length < 6) {
      throw new BadRequestException(
        'Name, 10-digit mobile number, and password (min 6 chars) are required.',
      );
    }

    const tenant: any = await this.prisma.tenant.findUnique({ where: { id: claims.tenantId } });
    if (isDeliveryPartner) {
      const activePartners = await this.prisma.user.count({
        where: {
          tenantId: claims.tenantId,
          role: 'STAFF',
          isActive: true,
          username: { startsWith: DELIVERY_PARTNER_USERNAME_PREFIX },
        },
      });
      if (activePartners >= 10) {
        throw new ForbiddenException(
          'Maximum 10 active Delivery Partner accounts per store.',
        );
      }
    } else if (tenant && claims.role !== 'SUPER_ADMIN') {
      const tier = String(tenant.planTier || 'TRIAL').toUpperCase();
      const maxStaff = Number(
        tenant.maxStaffCount ?? (tier === 'PRO' ? 999 : tier === 'GROWTH' ? 5 : 1),
      );
      if (tier !== 'PRO' && maxStaff < 999) {
        const activeStaffCount = await this.prisma.user.count({
          where: {
            tenantId: claims.tenantId,
            role: 'STAFF',
            isActive: true,
            OR: [
              { username: null },
              { NOT: { username: { startsWith: DELIVERY_PARTNER_USERNAME_PREFIX } } },
            ],
          },
        });
        if (activeStaffCount >= maxStaff) {
          throw new ForbiddenException(
            `Your ${tier} plan allows up to ${maxStaff} active counter staff login(s). Upgrade plan to add more counter staff.`,
          );
        }
      }
    }

    const existing = await this.prisma.user.findFirst({ where: { phone } });
    if (existing) {
      throw new BadRequestException('This mobile number is already registered.');
    }

    const created = await this.prisma.user.create({
      data: {
        tenantId: claims.tenantId,
        name,
        phone,
        ...(isDeliveryPartner
          ? { username: `${DELIVERY_PARTNER_USERNAME_PREFIX}${phone}` }
          : {}),
        role: 'STAFF',
        passwordHash: hashPassword(password),
        isActive: true,
      },
      select: {
        id: true,
        name: true,
        phone: true,
        username: true,
        role: true,
        isActive: true,
        createdAt: true,
      },
    });

    return {
      ...created,
      staffType: isDeliveryPartner ? 'DELIVERY_PARTNER' : 'COUNTER_STAFF',
      isDeliveryPartner,
    };
  }

  @Patch('team/:targetUserId')
  async updateStaff(
    @Req() req: any,
    @Headers('authorization') authHeader: string | undefined,
    @Param('targetUserId') targetUserId: string,
    @Body() body: { isActive?: boolean; name?: string; phone?: string },
  ) {
    const claims = this.assertActiveClaims(req, authHeader);
    if (claims.role !== 'OWNER' && claims.role !== 'SUPER_ADMIN') {
      throw new ForbiddenException('Only Store Owners can manage counter staff.');
    }

    const target = await this.prisma.user.findFirst({
      where: {
        id: targetUserId,
        ...(claims.tenantId ? { tenantId: claims.tenantId } : {}),
      },
    });
    if (!target) throw new NotFoundException('Staff member not found.');
    if (target.role === 'OWNER') {
      throw new ForbiddenException('Store Owner account cannot be modified here.');
    }

    const patch: any = {};
    if (body.isActive !== undefined) patch.isActive = Boolean(body.isActive);
    if (body.name !== undefined) {
      const trimmed = body.name.trim();
      if (!trimmed) throw new BadRequestException('Staff name cannot be empty.');
      patch.name = trimmed;
    }
    if (body.phone !== undefined) {
      const normalized = normalizePhone(body.phone);
      if (normalized.length < 10) {
        throw new BadRequestException('Please enter a valid 10-digit mobile number.');
      }
      const duplicate = await this.prisma.user.findFirst({
        where: { phone: normalized, id: { not: target.id } },
      });
      if (duplicate) {
        throw new BadRequestException('This mobile number is already used by another user.');
      }
      patch.phone = normalized;
    }

    return this.prisma.user.update({
      where: { id: target.id },
      data: patch,
      select: {
        id: true,
        name: true,
        phone: true,
        role: true,
        isActive: true,
        createdAt: true,
      },
    });
  }

  @Delete('team/:targetUserId')
  async deleteStaff(
    @Req() req: any,
    @Headers('authorization') authHeader: string | undefined,
    @Param('targetUserId') targetUserId: string,
  ) {
    const claims = this.assertActiveClaims(req, authHeader);
    if (claims.role !== 'OWNER' && claims.role !== 'SUPER_ADMIN') {
      throw new ForbiddenException('Only Store Owners can remove counter staff.');
    }

    const target = await this.prisma.user.findFirst({
      where: {
        id: targetUserId,
        ...(claims.tenantId ? { tenantId: claims.tenantId } : {}),
      },
    });
    if (!target) throw new NotFoundException('Staff member not found.');
    if (target.role === 'OWNER') {
      throw new ForbiddenException('Store Owner account cannot be deleted.');
    }

    await this.prisma.user.delete({ where: { id: target.id } });
    return { deleted: true, id: target.id };
  }

  @Post('team/:targetUserId/reset-password')
  async resetStaffPassword(
    @Req() req: any,
    @Headers('authorization') authHeader: string | undefined,
    @Param('targetUserId') targetUserId: string,
    @Body() body: { newPassword?: string },
  ) {
    const claims = this.assertActiveClaims(req, authHeader);
    if (claims.role !== 'OWNER' && claims.role !== 'SUPER_ADMIN') {
      throw new ForbiddenException('Only Store Owners can reset staff passwords.');
    }

    const newPassword = (body.newPassword || '').trim();
    if (newPassword.length < 6) {
      throw new BadRequestException('New password must be at least 6 characters.');
    }

    const target = await this.prisma.user.findFirst({
      where: {
        id: targetUserId,
        ...(claims.tenantId ? { tenantId: claims.tenantId } : {}),
      },
    });
    if (!target) throw new NotFoundException('Staff member not found.');

    await this.prisma.user.update({
      where: { id: target.id },
      data: { passwordHash: hashPassword(newPassword) },
    });

    return { success: true, message: `Password reset for ${target.name}.` };
  }
}