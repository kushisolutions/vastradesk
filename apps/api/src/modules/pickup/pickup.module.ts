import { Module } from '@nestjs/common';
import { PrismaService } from '../../common/prisma/prisma.service';
import { PublicPickupController } from './public-pickup.controller';
import { PickupDispatchController } from './pickup-dispatch.controller';

@Module({
  controllers: [PublicPickupController, PickupDispatchController],
  providers: [PrismaService],
})
export class PickupModule {}