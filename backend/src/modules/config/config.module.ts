import { Module } from '@nestjs/common';
import { ConfigModule as NestConfigModule } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { PrismaModule } from '../../prisma/prisma.module';
import { ConfigController } from './config.controller';
import { ConfigService } from './config.service';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';

@Module({
  imports: [NestConfigModule, JwtModule.register({}), PrismaModule],
  controllers: [ConfigController],
  providers: [ConfigService, JwtAuthGuard, RolesGuard],
  exports: [ConfigService],
})
export class AppConfigModule {}
