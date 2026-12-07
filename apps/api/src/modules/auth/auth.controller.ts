import {
  Controller,
  Post,
  Get,
  Body,
  Req,
  UnauthorizedException,
  BadRequestException,
  UseGuards,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcryptjs';
import { PrismaService } from '../../common/prisma/prisma.service';
import { JwtAuthGuard } from '../../common/auth/jwt-auth.guard';

@Controller('api/v1/auth')
export class AuthController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
  ) {}

  @Post('login')
  async login(@Body() body: { phone: string; password: string }) {
    const user = await this.prisma.user.findFirst({
      where: { phone: body.phone, isActive: true },
      include: { tenant: true },
    });

    if (!user || !(await bcrypt.compare(body.password, user.passwordHash))) {
      throw new UnauthorizedException('Invalid phone or password');
    }

    if (user.tenant && user.tenant.status === 'SUSPENDED') {
      throw new UnauthorizedException('Store account is suspended. Contact platform support.');
    }

    const payload = {
      sub: user.id,
      tenantId: user.tenantId,
      role: user.role,
      name: user.name,
    };

    return {
      accessToken: this.jwtService.sign(payload, {
        secret: process.env.JWT_SECRET || 'dev-secret',
        expiresIn: '7d',
      }),
      user: {
        id: user.id,
        name: user.name,
        phone: user.phone,
        role: user.role,
        tenantId: user.tenantId,
        storeName: user.tenant?.name ?? 'VastraDesk HQ',
        storeCode: user.tenant?.storeCode ?? 'ADMIN',
        upiVpa: user.tenant?.upiVpa ?? '',
      },
    };
  }

  @Get('me')
  @UseGuards(JwtAuthGuard)
  async me(@Req() req: any) {
    const user = await this.prisma.user.findUnique({
      where: { id: req.user.sub },
      include: { tenant: true },
    });
    if (!user || !user.isActive) throw new UnauthorizedException();
    return {
      id: user.id,
      name: user.name,
      phone: user.phone,
      role: user.role,
      tenantId: user.tenantId,
      storeName: user.tenant?.name ?? 'VastraDesk HQ',
      storeCode: user.tenant?.storeCode ?? 'ADMIN',
      upiVpa: user.tenant?.upiVpa ?? '',
    };
  }

  @Post('change-password')
  @UseGuards(JwtAuthGuard)
  async changePassword(
    @Req() req: any,
    @Body() body: { currentPassword: string; newPassword: string },
  ) {
    if (!body.currentPassword || !body.newPassword || body.newPassword.length < 6) {
      throw new BadRequestException('New password must be at least 6 characters.');
    }

    const user = await this.prisma.user.findUnique({ where: { id: req.user.sub } });
    if (!user || !(await bcrypt.compare(body.currentPassword, user.passwordHash))) {
      throw new UnauthorizedException('Current password is incorrect.');
    }

    const passwordHash = await bcrypt.hash(body.newPassword, 10);
    await this.prisma.user.update({
      where: { id: user.id },
      data: { passwordHash },
    });

    return { message: 'Password updated successfully.' };
  }
}
