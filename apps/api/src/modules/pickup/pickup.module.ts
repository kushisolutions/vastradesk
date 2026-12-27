import { Module } from '@nestjs/common';
import { PrismaService } from '../../common/prisma/prisma.service';
import { PublicPickupController } from './public-pickup.controller';
import { PickupDispatchController } from './pickup-dispatch.controller';
import { PublicRiderStopController } from './public-rider-stop.controller';

@Module({
  controllers: [
    PublicPickupController,
    PickupDispatchController,
    PublicRiderStopController,
  ],
  providers: [PrismaService],
})
export class PickupModule {}