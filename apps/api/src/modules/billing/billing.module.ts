import { Module } from '@nestjs/common';
import { PrismaService } from '../../common/prisma/prisma.service';
import { BillingController } from './billing.controller';
import { BillingService } from './billing.service';

@Module({
  controllers: [BillingController],
  providers: [PrismaService, BillingService],
})
export class BillingModule {}