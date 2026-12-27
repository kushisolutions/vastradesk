import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  Module,
} from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { JwtModule } from '@nestjs/jwt';
import { PrismaService } from './common/prisma/prisma.service';
import { verifyRequestSession } from './common/auth/session.util';
import { EVENT_BUS } from './common/events/event-bus.interface';
import { PgBossEventBus } from './common/events/pg-boss.event-bus';
import { MessagingModule } from './common/messaging/messaging.module';
import { R2StorageService } from './common/storage/r2.service';
import { AuthController } from './modules/auth/auth.controller';
import { AdminController } from './modules/admin/admin.controller';
import { StoreController } from './modules/store/store.controller';
import { StoreService } from './modules/store/store.service';
import { OrdersController } from './modules/orders/orders.controller';
import { OrdersService } from './modules/orders/orders.service';
import { CustomerHistoryService } from './modules/orders/customer-history.service';
import { PublicController } from './modules/public/public.controller';
import { PickupModule } from './modules/pickup/pickup.module';
import { WhatsAppWorker } from './modules/notifications/whatsapp.worker';
import { WhatsappController } from './modules/notifications/whatsapp.controller';
import { WhatsAppConsumer } from './modules/notifications/whatsapp.consumer';
import { BillingModule } from './modules/billing/billing.module';
import { FeedbackModule } from './modules/feedback/feedback.module';

const ACTIVATION_ALLOWED_PATHS = new Set([
  '/auth/activate-account',
  '/api/v1/auth/activate-account',
  '/auth/request-activation-resend',
  '/api/v1/auth/request-activation-resend',
  '/auth/logout',
  '/api/v1/auth/logout',
]);

@Injectable()
export class ActivationScopeGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest();
    const rawUrl = String(req?.originalUrl || req?.url || '').split('?')[0];
    if (ACTIVATION_ALLOWED_PATHS.has(rawUrl)) {
      return true;
    }

    const authHeader = req?.headers?.authorization;
    const hasBearer =
      typeof authHeader === 'string' && authHeader.toLowerCase().startsWith('bearer ');
    const hasCookieToken = Boolean(
      req?.cookies?.vastradesk_session ||
        req?.cookies?.token ||
        String(req?.headers?.cookie || '').includes('vastradesk_session='),
    );

    if (!hasBearer && !hasCookieToken) {
      return true;
    }

    try {
      const claims: any = verifyRequestSession(req, authHeader);
      if (claims?.scope === 'ACTIVATION_ONLY') {
        throw new ForbiddenException(
          'Password change and 8-character WhatsApp activation code verification required.',
        );
      }
    } catch (err) {
      if (err instanceof ForbiddenException) throw err;
    }

    return true;
  }
}

@Module({
  imports: [
    JwtModule.register({ global: true }),
    BillingModule,
    FeedbackModule,
    MessagingModule,
    PickupModule,
  ],
  controllers: [
    AuthController,
    AdminController,
    StoreController,
    OrdersController,
    PublicController,
    WhatsappController,
    WhatsAppConsumer,
  ],
  providers: [
    PrismaService,
    StoreService,
    R2StorageService,
    { provide: EVENT_BUS, useClass: PgBossEventBus },
    OrdersService,
    CustomerHistoryService,
    WhatsAppWorker,
    { provide: APP_GUARD, useClass: ActivationScopeGuard },
  ],
})
export class AppModule {}