import {
  Body,
  Controller,
  Get,
  Patch,
  Post,
  Query,
  Param,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { UserRole, UserStatus } from '@prisma/client';
import { AdminService } from './admin.service';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';

@ApiTags('admin')
@ApiBearerAuth()
@Controller('admin')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.ADMIN)
export class AdminController {
  constructor(private readonly admin: AdminService) {}

  @Get('stats')
  stats() {
    return this.admin.stats();
  }

  @Get('users')
  users(@Query('page') page = 1, @Query('limit') limit = 20) {
    const take = Math.min(Number(limit) || 20, 100);
    const skip = (Number(page) - 1) * take;
    return this.admin.listUsers(skip, take);
  }

  @Patch('users/:id/status')
  updateStatus(@Param('id') id: string, @Body('status') status: UserStatus) {
    return this.admin.updateUserStatus(id, status);
  }

  @Post('users/:id/resend-verification')
  resend(@Param('id') id: string) {
    return this.admin.resendVerification(id);
  }

  @Get('vocabulary')
  vocab(
    @Query('page') page = 1,
    @Query('limit') limit = 50,
    @Query('languageCode') languageCode?: string,
  ) {
    const take = Math.min(Number(limit) || 50, 200);
    const skip = (Number(page) - 1) * take;
    return this.admin.listVocabulary(skip, take, languageCode);
  }

  @Post('vocabulary')
  upsert(@Body() body: any) {
    return this.admin.upsertVocabulary(body.id ?? null, body);
  }

  @Post('vocabulary/:id/delete')
  delete(@Param('id') id: string) {
    return this.admin.deleteVocabulary(id);
  }
}
