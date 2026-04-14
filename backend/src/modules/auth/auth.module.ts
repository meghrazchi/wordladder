import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { ConfigModule } from '@nestjs/config';
import { AuthService } from './auth.service';
import { AuthController } from './auth.controller';
import { PrismaModule } from '../../prisma/prisma.module';
import { MailerService } from '../../common/mail/mailer.service';
import { RewardsModule } from '../rewards/rewards.module';

@Module({
  imports: [
    ConfigModule,
    PrismaModule,
    RewardsModule,
    JwtModule.register({}),
  ],
  providers: [AuthService, MailerService],
  controllers: [AuthController],
})
export class AuthModule {}
