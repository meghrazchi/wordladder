import { Module } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { ConfigController } from './config.controller';
import { ConfigService } from './config.service';

@Module({
  controllers: [ConfigController],
  providers: [ConfigService, PrismaService],
})
export class AppConfigModule {}
