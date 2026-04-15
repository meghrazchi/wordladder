import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { PrismaModule } from '../../prisma/prisma.module';
import { RewardsModule } from '../rewards/rewards.module';
import { AiWritingReviewController } from './ai-writing-review.controller';
import { AiWritingReviewService } from './ai-writing-review.service';

@Module({
  imports: [ConfigModule, PrismaModule, RewardsModule],
  controllers: [AiWritingReviewController],
  providers: [AiWritingReviewService],
})
export class AiWritingReviewModule {}
