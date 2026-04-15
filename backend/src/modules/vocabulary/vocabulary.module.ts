import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { PrismaModule } from '../../prisma/prisma.module';
import { AppConfigModule } from '../config/config.module';
import { RewardsModule } from '../rewards/rewards.module';
import { VocabularyController } from './vocabulary.controller';
import { VocabularyService } from './vocabulary.service';
import { VocabularyEmbeddingService } from './vocabulary-embedding.service';

@Module({
  imports: [ConfigModule, PrismaModule, AppConfigModule, RewardsModule],
  controllers: [VocabularyController],
  providers: [VocabularyService, VocabularyEmbeddingService],
  exports: [VocabularyEmbeddingService],
})
export class VocabularyModule {}
