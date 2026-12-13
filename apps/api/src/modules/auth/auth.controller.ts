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
import { createHmac, randomBytes, randomUUID, scryptSync, timingSafeEqual } from 'crypto';
import { PrismaService } from '../../common/prisma/prisma.service';
import { runtimeCache } from '../../common/cache/runtime-cache';
import {
  getJwtSecret,
  verifyRequestSession,
  buildSessionCookie,
  buildClearSessionCookie,
} from '../../common/auth/session.util';

let bcryptLib: any = null;
try {
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  bcryptLib = require('bcryptjs');
} catch {
  bcryptLib = null;
}

// In-memory revoked token IDs (jti); back with DB/Redis in multi-instance production
const revokedTokenIds = new Map<string, number>();

function recordRevokedJti(jti?: string, expSec?: number) {
  if (!jti) return;
  const nowSec = Math.floor(Date.now() / 1000);
  // Prune expired entries opportunistically
  for (const [key, exp] of revokedTokenIds.entries()) {
    if (exp <= nowSec) revokedTokenIds.delete(key);
  }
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

function signHs256Token(payload: Record<string, any>, secret: string): string {
  const header = { alg: 'HS256', typ: 'JWT' };
  const nowSec = Math.floor(Date.now() / 1000);
  const expSec = nowSec + 7 * 24 * 60 * 60;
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

@Controller(['auth', 'api/v1/auth'])
export class AuthController {
  constructor(private readonly prisma: PrismaService) {}

  private async syncTenantSubscriptionState(tenant: any): Promise<any> {
    if (!tenant) return null;
    const nowMs = Date.now();
    const tier = String(tenant.planTier || 'TRIAL').toUpperCase();
    const subStatus = String(
      tenant.subscriptionStatus || (tier === 'TRIAL' ? 'TRIALING' : 'ACTIVE'),
    ).toUpperCase();

    let shouldExpire = false;
    if ((tier === 'TRIAL' || subStatus === 'TRIALING') && tenant.trialEndsAt) {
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

    return this.prisma.tenant.update({
      where: { id: tenant.id },
      data: { subscriptionStatus: 'EXPIRED' } as any,
    });
  }

  private serializeUser(user: any) {
    return {
      id: user.id,
      name: user.name,
      phone: user.phone,
      role: user.role,
      tenantId: user.tenantId,
      isActive: user.isActive,
    };
  }

  private serializeTenant(tenant: any) {
    if (!tenant) return null;
    const tier = String(tenant.planTier || 'TRIAL').toUpperCase();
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
      subscriptionStatus:
        tenant.subscriptionStatus || (tier === 'TRIAL' ? 'TRIALING' : 'ACTIVE'),
      billingCycle: tenant.billingCycle || 'MONTHLY',
      trialEndsAt: tenant.trialEndsAt || null,
      currentPeriodStart: tenant.currentPeriodStart || null,
      currentPeriodEnd: tenant.currentPeriodEnd || null,
      maxStaffCount: tenant.maxStaffCount ?? (tier === 'PRO' ? 999 : tier === 'GROWTH' ? 5 : 1),
      waQuotaMonthly: tenant.waQuotaMonthly ?? (tier === 'TRIAL' ? 150 : 800),
      waUsedCurrent: tenant.waUsedCurrent ?? 0,
    };
  }

  private issueTokenForUser(user: any, overrides?: { tenantId?: string | null; role?: string }) {
    const effectiveTenantId =
      overrides?.tenantId !== undefined ? overrides.tenantId : user.tenantId;
    const effectiveRole = overrides?.role || user.role;
    return signHs256Token(
      {
        sub: user.id,
        jti: randomUUID(),
        role: effectiveRole,
        baseRole: user.role,
        tenantId: effectiveTenantId,
      },
      getJwtSecret(),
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
    return claims;
  }

  @Post('login')
  async login(
    @Body() body: { phone?: string; mobile?: string; password?: string },
    @Req() req: any,
    @Res({ passthrough: true }) res: any,
  ) {
    const phone = normalizePhone(body.phone || body.mobile || '');
    const password = (body.password || '').trim();

    if (!phone || !password) {
      throw new BadRequestException('Please enter your mobile number and password.');
    }

    const user = await this.prisma.user.findFirst({
      where: { phone },
      include: { tenant: true },
    });

    if (!user || !verifyPassword(password, user.passwordHash)) {
      throw new UnauthorizedException('Invalid mobile number or password.');
    }

    if (!user.isActive) {
      throw new UnauthorizedException('Your account has been deactivated. Contact support.');
    }

    const syncedTenant = await this.syncTenantSubscriptionState(user.tenant);
    const token = this.issueTokenForUser(user);
    this.setSessionCookie(res, req, token);

    return {
      user: this.serializeUser(user),
      tenant: this.serializeTenant(syncedTenant),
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
      const user = await this.prisma.user.findUnique({
        where: { id: claims.sub },
        include: { tenant: true },
      });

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
    const user = await this.prisma.user.findUnique({
      where: { id: claims.sub },
      include: { tenant: true },
    });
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

    const user = await this.prisma.user.findUnique({ where: { id: claims.sub } });
    if (!user || !verifyPassword(currentPassword, user.passwordHash)) {
      throw new UnauthorizedException('Current password is incorrect.');
    }

    await this.prisma.user.update({
      where: { id: user.id },
      data: { passwordHash: hashPassword(newPassword) },
    });

    recordRevokedJti(claims?.jti, claims?.exp);
    res?.setHeader?.('Set-Cookie', buildClearSessionCookie(req));

    return { success: true, message: 'Password updated successfully. Please sign in again.' };
  }

  @Post('forgot-lookup')
  async forgotLookup(@Body() body: { phone?: string; mobile?: string }) {
    const phone = normalizePhone(body.phone || body.mobile || '');
    if (!phone || phone.length < 10) {
      throw new BadRequestException('Enter your registered 10-digit mobile number.');
    }

    const user = await this.prisma.user.findFirst({
      where: { phone },
      include: { tenant: true },
    });

    if (!user) {
      throw new NotFoundException('No account found with this mobile number.');
    }

    return {
      found: true,
      name: user.name,
      phone: user.phone,
      role: user.role,
      storeName: user.tenant?.name || 'VastraDesk Platform',
      storeCode: user.tenant?.storeCode || 'ADMIN',
      accountStatus: user.isActive ? 'ACTIVE' : 'INACTIVE',
    };
  }

  @Post('reset-password')
  async resetPassword(
    @Body() body: { phone?: string; mobile?: string; newPassword?: string },
  ) {
    const phone = normalizePhone(body.phone || body.mobile || '');
    const newPassword = (body.newPassword || '').trim();

    if (!phone || phone.length < 10) {
      throw new BadRequestException('Enter a valid 10-digit mobile number.');
    }
    if (!newPassword || newPassword.length < 6) {
      throw new BadRequestException('New password must be at least 6 characters.');
    }

    const user = await this.prisma.user.findFirst({ where: { phone } });
    if (!user) {
      throw new NotFoundException('No account found with this mobile number.');
    }

    await this.prisma.user.update({
      where: { id: user.id },
      data: { passwordHash: hashPassword(newPassword) },
    });

    return { success: true, message: 'Password reset complete. You can sign in now.' };
  }

  @Get('team')
  async listTeam(@Req() req: any, @Headers('authorization') authHeader?: string) {
    const claims = this.assertActiveClaims(req, authHeader);
    if (!claims.tenantId) return [];

    return this.prisma.user.findMany({
      where: { tenantId: claims.tenantId },
      select: {
        id: true,
        name: true,
        phone: true,
        role: true,
        isActive: true,
        createdAt: true,
      },
      orderBy: { createdAt: 'asc' },
    });
  }

  @Post('team')
  async createStaff(
    @Req() req: any,
    @Headers('authorization') authHeader: string | undefined,
    @Body() body: { name?: string; phone?: string; password?: string; role?: string },
  ) {
    const claims = this.assertActiveClaims(req, authHeader);
    if (claims.role !== 'OWNER' && claims.role !== 'SUPER_ADMIN') {
      throw new ForbiddenException('Only Store Owners can add counter staff.');
    }
    if (!claims.tenantId) {
      throw new BadRequestException('No store associated with this session.');
    }

    const name = (body.name || '').trim();
    const phone = normalizePhone(body.phone || '');
    const password = (body.password || '').trim();

    if (!name || phone.length < 10 || password.length < 6) {
      throw new BadRequestException(
        'Staff name, 10-digit mobile number, and password (min 6 chars) are required.',
      );
    }

    const tenant: any = await this.prisma.tenant.findUnique({ where: { id: claims.tenantId } });
    if (tenant && claims.role !== 'SUPER_ADMIN') {
      const tier = String(tenant.planTier || 'TRIAL').toUpperCase();
      const maxStaff = Number(
        tenant.maxStaffCount ?? (tier === 'PRO' ? 999 : tier === 'GROWTH' ? 5 : 1),
      );
      if (tier !== 'PRO' && maxStaff < 999) {
        const activeStaffCount = await this.prisma.user.count({
          where: { tenantId: claims.tenantId, role: 'STAFF', isActive: true },
        });
        if (activeStaffCount >= maxStaff) {
          throw new ForbiddenException(
            `Your ${tier} plan allows up to ${maxStaff} active counter staff login(s). Upgrade plan to add more staff.`,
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
        role: 'STAFF',
        passwordHash: hashPassword(password),
        isActive: true,
      },
      select: {
        id: true,
        name: true,
        phone: true,
        role: true,
        isActive: true,
        createdAt: true,
      },
    });

    return created;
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