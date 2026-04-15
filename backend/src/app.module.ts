import { CacheModule } from '@nestjs/cache-manager';
import { Module } from '@nestjs/common';
import { APP_FILTER, APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { ConfigModule } from '@nestjs/config';
import { HealthModule } from './modules/health/health.module';
import { SessionsModule } from './modules/sessions/sessions.module';
import { VocabularyModule } from './modules/vocabulary/vocabulary.module';
import { AuthModule } from './modules/auth/auth.module';
import { AppConfigModule } from './modules/config/config.module';
import { PrismaModule } from './prisma/prisma.module';
import { AdminModule } from './modules/admin/admin.module';
import { QuizModule } from './modules/quiz/quiz.module';
import { RewardsModule } from './modules/rewards/rewards.module';
import { AiConversationModule } from './modules/ai-conversation/ai-conversation.module';
import { AiWritingReviewModule } from './modules/ai-writing-review/ai-writing-review.module';
import { ApiKeyGuard } from './common/guards/api-key.guard';
import { RateLimitGuard } from './common/guards/rate-limit.guard';
import { LoggingInterceptor } from './common/interceptors/logging.interceptor';
import { AllExceptionsFilter } from './common/filters/all-exceptions.filter';
import { RateLimitService } from './common/services/rate-limit.service';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: ['.env', '../.env'],
    }),
    CacheModule.register({
      isGlobal: true,
      ttl: 5000,
    }),
    PrismaModule,
    HealthModule,
    SessionsModule,
    VocabularyModule,
    AuthModule,
    AppConfigModule,
    AdminModule,
    QuizModule,
    RewardsModule,
    AiConversationModule,
    AiWritingReviewModule,
  ],
  providers: [
    RateLimitService,
    {
      provide: APP_GUARD,
      useClass: ApiKeyGuard,
    },
    {
      provide: APP_GUARD,
      useClass: RateLimitGuard,
    },
    {
      provide: APP_INTERCEPTOR,
      useClass: LoggingInterceptor,
    },
    {
      provide: APP_FILTER,
      useClass: AllExceptionsFilter,
    },
  ],
})
export class AppModule {}
