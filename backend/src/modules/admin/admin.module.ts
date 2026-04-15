import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { PrismaModule } from '../../prisma/prisma.module';
import { AdminController } from './admin.controller';
import { AdminService } from './admin.service';
import { RolesGuard } from '../../common/guards/roles.guard';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { MailerService } from '../../common/mail/mailer.service';
import { RewardsModule } from '../rewards/rewards.module';
import { VocabularyModule } from '../vocabulary/vocabulary.module';

@Module({
  imports: [ConfigModule, JwtModule.register({}), PrismaModule, RewardsModule, VocabularyModule],
  controllers: [AdminController],
  providers: [AdminService, JwtAuthGuard, RolesGuard, MailerService],
})
export class AdminModule {}
