import { Module } from '@nestjs/common';
import { PrismaService } from '../../common/prisma/prisma.service';
import { BillingController } from './billing.controller';
import { BillingService } from './billing.service';
import { WaTopupController } from './wa-topup.controller';

@Module({
  controllers: [BillingController, WaTopupController],
  providers: [PrismaService, BillingService],
})
export class BillingModule {}