import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { PrismaModule } from '../../prisma/prisma.module';
import { RewardsModule } from '../rewards/rewards.module';
import { AiConversationController } from './ai-conversation.controller';
import { AiConversationService } from './ai-conversation.service';

@Module({
  imports: [ConfigModule, PrismaModule, RewardsModule],
  controllers: [AiConversationController],
  providers: [AiConversationService],
})
export class AiConversationModule {}
