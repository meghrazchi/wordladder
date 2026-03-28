import { Body, Controller, Get, HttpCode, HttpStatus, Post, UseGuards } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { UserRole } from '@prisma/client';
import { Public } from '../../common/decorators/public.decorator';
import { RateLimit } from '../../common/decorators/rate-limit.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { ConfigService } from './config.service';
import { LanguageDto, UpdateLanguagesDto } from './dto/language.dto';
import { StudyConfigDto, UpdateStudyConfigDto } from './dto/study-config.dto';

@ApiTags('config')
@Controller('config')
export class ConfigController {
  constructor(private readonly configService: ConfigService) {}

  @Public()
  @Get('languages')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'List available learning languages' })
  @ApiOkResponse({ type: [LanguageDto] })
  getLanguages(): Promise<LanguageDto[]> {
    return this.configService.getLanguages();
  }

  @Post('languages')
  @RateLimit({ limit: 30, windowMs: 60 * 1000, keyPrefix: 'admin:config:languages' })
  @HttpCode(HttpStatus.OK)
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN)
  @ApiOperation({ summary: 'Update learning language availability (admin)' })
  @ApiOkResponse({ type: [LanguageDto] })
  updateLanguages(@Body() dto: UpdateLanguagesDto): Promise<LanguageDto[]> {
    return this.configService.updateLanguages(dto);
  }

  @Public()
  @Get('study')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Read study curriculum configuration' })
  @ApiOkResponse({ type: StudyConfigDto })
  getStudyConfig(): Promise<StudyConfigDto> {
    return this.configService.getStudyConfig();
  }

  @Post('study')
  @RateLimit({ limit: 30, windowMs: 60 * 1000, keyPrefix: 'admin:config:study' })
  @HttpCode(HttpStatus.OK)
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN)
  @ApiOperation({ summary: 'Update study curriculum configuration (admin)' })
  @ApiOkResponse({ type: StudyConfigDto })
  updateStudyConfig(@Body() dto: UpdateStudyConfigDto): Promise<StudyConfigDto> {
    return this.configService.updateStudyConfig(dto);
  }
}
