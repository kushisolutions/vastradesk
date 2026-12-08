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
  NotFoundException,
  ForbiddenException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { createHash, randomBytes, scryptSync, timingSafeEqual } from 'crypto';
import { PrismaService } from '../../common/prisma/prisma.service';
import {
  buildClearSessionCookie,
  buildSessionCookie,
  getJwtSecret,
  verifyRequestSession,
} from '../../common/auth/session.util';

let bcryptLib: any = null;
try {
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  bcryptLib = require('bcryptjs');
} catch {
  bcryptLib = null;
}

function hashPassword(plain: string): string {
  if (bcryptLib) {
    return bcryptLib.hashSync(plain, 10);
  }
  const salt = randomBytes(16).toString('hex');
  const derived = scryptSync(plain, salt, 64).toString('hex');
  return `scrypt:${salt}:${derived}`;
}

function verifyPassword(plain: string, storedHash: string): boolean {
  if (!storedHash) return false;
  if (storedHash.startsWith('$2a$') || storedHash.startsWith('$2b$') || storedHash.startsWith('$2y$')) {
    return bcryptLib ? bcryptLib.compareSync(plain, storedHash) : false;
  }
  if (storedHash.startsWith('scrypt:')) {
    const [, salt, keyHex] = storedHash.split(':');
    if (!salt || !keyHex) return false;
    const derived = scryptSync(plain, salt, 64);
    const keyBuf = Buffer.from(keyHex, 'hex');
    return keyBuf.length === derived.length && timingSafeEqual(keyBuf, derived);
  }
  const sha = createHash('sha256').update(plain).digest('hex');
  return storedHash === sha || storedHash === plain;
}

function normalizePhone(raw: string): string {
  const digits = (raw || '').replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('91')) return digits.slice(2);
  if (digits.length === 11 && digits.startsWith('0')) return digits.slice(1);
  return digits;
}

@Controller(['auth', 'api/v1/auth'])
export class AuthController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
  ) {}

  private serializeTenant(tenant: any) {
    if (!tenant) return null;
    return {
      id: tenant.id,
      name: tenant.name,
      storeCode: tenant.storeCode,
      upiId: tenant.upiId || '',
      phone: tenant.phone || '',
      address: tenant.address || '',
    };
  }

  @Post('login')
  async login(
    @Body() body: { phone?: string; identifier?: string; password?: string },
    @Req() req: any,
    @Res({ passthrough: true }) res: any,
  ) {
    const rawId = (body.phone || body.identifier || '').trim();
    const password = (body.password || '').trim();
    if (!rawId || !password) {
      throw new BadRequestException('Please enter your mobile number or username and password.');
    }

    const phone = normalizePhone(rawId);
    const candidates = await this.prisma.user.findMany({
      where: {
        isActive: true,
        OR: [
          { phone: rawId },
          ...(phone ? [{ phone }] : []),
          { name: { equals: rawId, mode: 'insensitive' } },
        ],
      },
      include: { tenant: true },
    });

    const validUsers = candidates.filter((u) => verifyPassword(password, u.passwordHash));
    if (validUsers.length === 0) {
      throw new UnauthorizedException('Invalid mobile number/username or password.');
    }

    const user =
      validUsers.find((u) => u.role === 'SUPER_ADMIN') ||
      validUsers.find((u) => u.role === 'OWNER') ||
      validUsers[0];

    const token = this.jwtService.sign(
      {
        sub: user.id,
        userId: user.id,
        tenantId: user.tenantId,
        role: user.role,
        name: user.name,
        phone: user.phone,
        previewMode: false,
      },
      { secret: getJwtSecret(), expiresIn: '7d' },
    );

    res.setHeader('Set-Cookie', buildSessionCookie(token, req));

    return {
      user: {
        id: user.id,
        name: user.name,
        phone: user.phone,
        role: user.role,
        tenantId: user.tenantId,
      },
      tenant: user.role === 'SUPER_ADMIN' ? null : this.serializeTenant(user.tenant),
    };
  }

  @Post('logout')
  async logout(@Req() req: any, @Res({ passthrough: true }) res: any) {
    res.setHeader('Set-Cookie', buildClearSessionCookie(req));
    return { success: true };
  }

  @Post('switch-store/:tenantId')
  async switchStore(
    @Param('tenantId') tenantId: string,
    @Req() req: any,
    @Res({ passthrough: true }) res: any,
    @Headers('authorization') authHeader?: string,
  ) {
    const claims = verifyRequestSession(req, authHeader);
    if (claims.role !== 'SUPER_ADMIN') {
      throw new ForbiddenException('Only Super Admins can switch stores.');
    }

    const tenant = await this.prisma.tenant.findUnique({ where: { id: tenantId } });
    if (!tenant) throw new NotFoundException('Store not found.');

    const token = this.jwtService.sign(
      {
        sub: claims.userId || claims.sub,
        userId: claims.userId || claims.sub,
        tenantId: tenant.id,
        role: 'SUPER_ADMIN',
        name: claims.name,
        phone: claims.phone,
        previewMode: true,
      },
      { secret: getJwtSecret(), expiresIn: '7d' },
    );

    res.setHeader('Set-Cookie', buildSessionCookie(token, req));

    return {
      tenant: this.serializeTenant(tenant),
    };
  }

  @Post('exit-store')
  async exitStore(
    @Req() req: any,
    @Res({ passthrough: true }) res: any,
    @Headers('authorization') authHeader?: string,
  ) {
    const claims = verifyRequestSession(req, authHeader);
    if (claims.role !== 'SUPER_ADMIN') {
      throw new ForbiddenException('Only Super Admins can access Admin Console.');
    }

    const user = await this.prisma.user.findUnique({
      where: { id: claims.userId || claims.sub },
    });

    const token = this.jwtService.sign(
      {
        sub: claims.userId || claims.sub,
        userId: claims.userId || claims.sub,
        tenantId: user?.tenantId || claims.tenantId,
        role: 'SUPER_ADMIN',
        name: user?.name || claims.name,
        phone: user?.phone || claims.phone,
        previewMode: false,
      },
      { secret: getJwtSecret(), expiresIn: '7d' },
    );

    res.setHeader('Set-Cookie', buildSessionCookie(token, req));
    return { success: true };
  }

  @Get('me')
  async getProfile(@Req() req: any, @Headers('authorization') authHeader?: string) {
    const claims = verifyRequestSession(req, authHeader);
    const user = await this.prisma.user.findUnique({
      where: { id: claims.userId || claims.sub },
      include: { tenant: true },
    });

    if (!user || !user.isActive) {
      throw new UnauthorizedException('Account not found or inactive.');
    }

    // If Super Admin is previewing a specific store, load that store from DB
    let activeTenant = user.role === 'SUPER_ADMIN' ? null : user.tenant;
    if (user.role === 'SUPER_ADMIN' && claims.previewMode && claims.tenantId) {
      activeTenant = await this.prisma.tenant.findUnique({
        where: { id: claims.tenantId },
      });
    }

    return {
      user: {
        id: user.id,
        name: user.name,
        phone: user.phone,
        role: user.role,
        tenantId: user.tenantId,
      },
      tenant: this.serializeTenant(activeTenant),
      isAdminPreview: Boolean(user.role === 'SUPER_ADMIN' && claims.previewMode && activeTenant),
    };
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
    const claims = verifyRequestSession(req, authHeader);
    const userId = claims.userId || claims.sub;
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: { tenant: true },
    });
    if (!user) throw new NotFoundException('Account not found.');

    const nextPhone = body.phone ? normalizePhone(body.phone) : user.phone;
    if (nextPhone && nextPhone !== user.phone) {
      const conflict = await this.prisma.user.findFirst({
        where: { phone: nextPhone, id: { not: user.id } },
      });
      if (conflict) {
        throw new BadRequestException('This mobile number is already registered to another account.');
      }
    }

    const updatedUser = await this.prisma.user.update({
      where: { id: user.id },
      data: {
        ...(body.name?.trim() ? { name: body.name.trim() } : {}),
        ...(nextPhone ? { phone: nextPhone } : {}),
      },
    });

    let updatedTenant = user.tenant;
    if (user.tenantId && user.role === 'OWNER') {
      const tenantPatch: any = {};
      if (body.storeName?.trim()) tenantPatch.name = body.storeName.trim();
      if (body.upiId !== undefined) tenantPatch.upiId = body.upiId.trim() || null;
      if (body.storePhone !== undefined) tenantPatch.phone = body.storePhone.trim() || null;
      if (body.storeAddress !== undefined) tenantPatch.address = body.storeAddress.trim() || null;

      if (Object.keys(tenantPatch).length > 0) {
        updatedTenant = await this.prisma.tenant.update({
          where: { id: user.tenantId },
          data: tenantPatch,
        });
      }
    }

    return {
      user: {
        id: updatedUser.id,
        name: updatedUser.name,
        phone: updatedUser.phone,
        role: updatedUser.role,
        tenantId: updatedUser.tenantId,
      },
      tenant: updatedUser.role === 'SUPER_ADMIN' ? null : this.serializeTenant(updatedTenant),
    };
  }

  @Post('change-password')
  async changePassword(
    @Req() req: any,
    @Headers('authorization') authHeader: string | undefined,
    @Body() body: { currentPassword?: string; newPassword?: string },
  ) {
    const claims = verifyRequestSession(req, authHeader);
    const userId = claims.userId || claims.sub;
    const currentPassword = (body.currentPassword || '').trim();
    const newPassword = (body.newPassword || '').trim();

    if (!currentPassword || !newPassword) {
      throw new BadRequestException('Both current and new passwords are required.');
    }
    if (newPassword.length < 6) {
      throw new BadRequestException('New password must be at least 6 characters.');
    }

    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new NotFoundException('Account not found.');

    if (!verifyPassword(currentPassword, user.passwordHash)) {
      throw new UnauthorizedException('Current password is incorrect.');
    }

    await this.prisma.user.update({
      where: { id: user.id },
      data: { passwordHash: hashPassword(newPassword) },
    });

    return { success: true, message: 'Password updated successfully.' };
  }

  @Post('forgot-lookup')
  async forgotLookup(@Body() body: { identifier?: string }) {
    const raw = (body.identifier || '').trim();
    if (!raw) {
      throw new BadRequestException('Enter your registered mobile number or name.');
    }

    const phone = normalizePhone(raw);
    const matches = await this.prisma.user.findMany({
      where: {
        isActive: true,
        OR: [
          { phone: raw },
          ...(phone ? [{ phone }] : []),
          { name: { contains: raw, mode: 'insensitive' } },
        ],
      },
      include: { tenant: true },
      take: 5,
    });

    if (matches.length === 0) {
      throw new NotFoundException('No active account found with that mobile number or name.');
    }

    const accounts = await Promise.all(
      matches.map(async (u) => {
        let ownerContact: { name: string; phone: string } | null = null;
        if (u.role === 'STAFF' && u.tenantId) {
          const owner = await this.prisma.user.findFirst({
            where: { tenantId: u.tenantId, role: 'OWNER', isActive: true },
            select: { name: true, phone: true },
          });
          ownerContact = owner;
        }
        return {
          userId: u.id,
          name: u.name,
          phone: u.phone,
          role: u.role,
          storeName: u.role === 'SUPER_ADMIN' ? 'Platform Super Admin' : u.tenant?.name || 'Store',
          storeCode: u.role === 'SUPER_ADMIN' ? null : u.tenant?.storeCode || null,
          ownerContact,
        };
      }),
    );

    return { accounts };
  }

  @Post('reset-password')
  async resetPassword(
    @Body()
    body: {
      userId?: string;
      phone?: string;
      verificationCode?: string;
      newPassword?: string;
    },
  ) {
    const newPassword = (body.newPassword || '').trim();
    const verificationCode = (body.verificationCode || '').trim();

    if (newPassword.length < 6) {
      throw new BadRequestException('New password must be at least 6 characters.');
    }

    const user = body.userId
      ? await this.prisma.user.findUnique({ where: { id: body.userId }, include: { tenant: true } })
      : await this.prisma.user.findFirst({
          where: { phone: normalizePhone(body.phone || ''), isActive: true },
          include: { tenant: true },
        });

    if (!user || !user.isActive) {
      throw new NotFoundException('Account not found.');
    }

    const masterKey = (process.env.ADMIN_RECOVERY_KEY || 'VASTRADESK-2026').trim();

    if (user.role === 'SUPER_ADMIN') {
      if (verificationCode !== masterKey) {
        throw new ForbiddenException('Invalid Super Admin recovery key.');
      }
    } else if (user.role === 'OWNER') {
      const expectedStoreCode = (user.tenant?.storeCode || '').toUpperCase();
      if (
        verificationCode.toUpperCase() !== expectedStoreCode &&
        verificationCode !== masterKey
      ) {
        throw new ForbiddenException(
          'Store Code does not match this store owner account (e.g., ST01).',
        );
      }
    } else {
      if (verificationCode !== masterKey) {
        throw new ForbiddenException(
          'Counter staff passwords must be reset by your Store Owner from their Staff Management menu.',
        );
      }
    }

    await this.prisma.user.update({
      where: { id: user.id },
      data: { passwordHash: hashPassword(newPassword) },
    });

    return {
      success: true,
      phone: user.phone,
      message: 'Password reset successfully. You can now sign in.',
    };
  }

  @Get('team')
  async listTeam(@Req() req: any, @Headers('authorization') authHeader?: string) {
    const claims = verifyRequestSession(req, authHeader);
    const requesterId = claims.userId || claims.sub;

    if (claims.role !== 'OWNER') {
      throw new ForbiddenException('Only Store Owners can manage staff accounts.');
    }

    const staffMembers = await this.prisma.user.findMany({
      where: {
        tenantId: claims.tenantId,
        role: 'STAFF',
        id: { not: requesterId },
      },
      orderBy: [{ isActive: 'desc' }, { createdAt: 'desc' }],
    });

    return staffMembers.map((u) => ({
      id: u.id,
      name: u.name,
      phone: u.phone,
      role: u.role,
      isActive: u.isActive,
    }));
  }

  @Post('team')
  async addStaffMember(
    @Req() req: any,
    @Headers('authorization') authHeader: string | undefined,
    @Body() body: { name?: string; phone?: string; password?: string },
  ) {
    const claims = verifyRequestSession(req, authHeader);
    if (claims.role !== 'OWNER') {
      throw new ForbiddenException('Only Store Owners can add staff members.');
    }

    const name = (body.name || '').trim();
    const phone = normalizePhone(body.phone || '');
    const password = (body.password || 'Staff@123').trim();

    if (!name || phone.length < 10) {
      throw new BadRequestException('Enter a valid staff name and 10-digit mobile number.');
    }
    if (password.length < 6) {
      throw new BadRequestException('Password must be at least 6 characters.');
    }

    const existing = await this.prisma.user.findFirst({ where: { phone } });
    if (existing) {
      throw new BadRequestException('A user with this mobile number already exists.');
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
    });

    return {
      id: created.id,
      name: created.name,
      phone: created.phone,
      role: created.role,
      isActive: created.isActive,
      temporaryPassword: password,
    };
  }

  @Patch('team/:targetUserId')
  async updateTeamMember(
    @Req() req: any,
    @Headers('authorization') authHeader: string | undefined,
    @Param('targetUserId') targetUserId: string,
    @Body() body: { name?: string; phone?: string; isActive?: boolean },
  ) {
    const claims = verifyRequestSession(req, authHeader);
    const requesterId = claims.userId || claims.sub;

    if (targetUserId === requesterId) {
      throw new BadRequestException('Use Profile & Store UPI to edit your own account.');
    }

    const target = await this.prisma.user.findUnique({ where: { id: targetUserId } });
    if (!target) throw new NotFoundException('Staff member not found.');

    if (
      claims.role !== 'OWNER' ||
      target.tenantId !== claims.tenantId ||
      target.role !== 'STAFF'
    ) {
      throw new ForbiddenException('You do not have permission to edit this staff account.');
    }

    const patch: any = {};
    if (body.name !== undefined) {
      const trimmed = body.name.trim();
      if (!trimmed) throw new BadRequestException('Staff name cannot be empty.');
      patch.name = trimmed;
    }

    if (body.phone !== undefined) {
      const normalized = normalizePhone(body.phone);
      if (normalized.length < 10) {
        throw new BadRequestException('Enter a valid 10-digit mobile number.');
      }
      const conflict = await this.prisma.user.findFirst({
        where: { phone: normalized, id: { not: target.id } },
      });
      if (conflict) {
        throw new BadRequestException('Another account already uses this mobile number.');
      }
      patch.phone = normalized;
    }

    if (body.isActive !== undefined) {
      patch.isActive = Boolean(body.isActive);
    }

    const updated = await this.prisma.user.update({
      where: { id: target.id },
      data: patch,
    });

    return {
      id: updated.id,
      name: updated.name,
      phone: updated.phone,
      role: updated.role,
      isActive: updated.isActive,
    };
  }

  @Delete('team/:targetUserId')
  async deleteTeamMember(
    @Req() req: any,
    @Headers('authorization') authHeader: string | undefined,
    @Param('targetUserId') targetUserId: string,
  ) {
    const claims = verifyRequestSession(req, authHeader);
    const requesterId = claims.userId || claims.sub;

    if (targetUserId === requesterId) {
      throw new BadRequestException('You cannot delete your own account.');
    }

    const target = await this.prisma.user.findUnique({ where: { id: targetUserId } });
    if (!target) throw new NotFoundException('Staff member not found.');

    if (
      claims.role !== 'OWNER' ||
      target.tenantId !== claims.tenantId ||
      target.role !== 'STAFF'
    ) {
      throw new ForbiddenException('You do not have permission to remove this account.');
    }

    try {
      await this.prisma.user.delete({ where: { id: target.id } });
      return { deleted: true, id: target.id };
    } catch {
      await this.prisma.user.update({
        where: { id: target.id },
        data: { isActive: false },
      });
      return { deleted: true, deactivated: true, id: target.id };
    }
  }

  @Post('team/:targetUserId/reset-password')
  async resetTeamMemberPassword(
    @Req() req: any,
    @Headers('authorization') authHeader: string | undefined,
    @Param('targetUserId') targetUserId: string,
    @Body() body: { newPassword?: string },
  ) {
    const claims = verifyRequestSession(req, authHeader);
    const requesterId = claims.userId || claims.sub;

    if (targetUserId === requesterId) {
      throw new BadRequestException('Use the Change Password tab to update your own password.');
    }

    const target = await this.prisma.user.findUnique({ where: { id: targetUserId } });
    if (!target) throw new NotFoundException('Team member not found.');

    if (
      claims.role !== 'OWNER' ||
      target.tenantId !== claims.tenantId ||
      target.role !== 'STAFF'
    ) {
      throw new ForbiddenException('You do not have permission to reset this password.');
    }

    const newPassword = (body.newPassword || 'Welcome@123').trim();
    if (newPassword.length < 6) {
      throw new BadRequestException('Password must be at least 6 characters.');
    }

    await this.prisma.user.update({
      where: { id: target.id },
      data: { passwordHash: hashPassword(newPassword) },
    });

    return {
      success: true,
      name: target.name,
      phone: target.phone,
      newPassword,
    };
  }
}