import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { PrismaService } from './common/prisma/prisma.service';
import { EVENT_BUS } from './common/events/event-bus.interface';
import { PgBossEventBus } from './common/events/pg-boss.event-bus';
import { R2StorageService } from './common/storage/r2.service';
import { AuthController } from './modules/auth/auth.controller';
import { AdminController } from './modules/admin/admin.controller';
import { StoreController } from './modules/store/store.controller';
import { StoreService } from './modules/store/store.service';
import { OrdersController } from './modules/orders/orders.controller';
import { OrdersService } from './modules/orders/orders.service';
import { PublicController } from './modules/public/public.controller';
import { WhatsAppWorker } from './modules/notifications/whatsapp.worker';
import { WhatsappController } from './modules/notifications/whatsapp.controller';
import { BillingModule } from './modules/billing/billing.module';

@Module({
  imports: [JwtModule.register({ global: true }), BillingModule],
  controllers: [
    AuthController,
    AdminController,
    StoreController,
    OrdersController,
    PublicController,
    WhatsappController,
  ],
  providers: [
    PrismaService,
    StoreService,
    R2StorageService,
    { provide: EVENT_BUS, useClass: PgBossEventBus },
    OrdersService,
    WhatsAppWorker,
  ],
})
export class AppModule {}