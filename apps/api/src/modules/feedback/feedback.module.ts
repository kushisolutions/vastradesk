import { Module } from '@nestjs/common';
import { PrismaService } from '../../common/prisma/prisma.service';
import {
  FeedbackController,
  PublicFeedbackController,
} from './feedback.controller';
import { FeedbackService } from './feedback.service';

@Module({
  controllers: [FeedbackController, PublicFeedbackController],
  providers: [FeedbackService, PrismaService],
  exports: [FeedbackService],
})
export class FeedbackModule {}
