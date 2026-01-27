import { Body, Controller, Get, HttpCode, HttpStatus, Post } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Public } from '../../common/decorators/public.decorator';
import { ConfigService } from './config.service';
import { LanguageDto, UpdateLanguagesDto } from './dto/language.dto';

@ApiTags('config')
@Controller('config')
export class ConfigController {
  constructor(private readonly configService: ConfigService) {}

  @Public()
  @Get('languages')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'List available UI languages' })
  @ApiOkResponse({ type: [LanguageDto] })
  getLanguages(): Promise<LanguageDto[]> {
    return this.configService.getLanguages();
  }

  @Post('languages')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Update language availability (admin)' })
  @ApiOkResponse({ type: [LanguageDto] })
  updateLanguages(@Body() dto: UpdateLanguagesDto): Promise<LanguageDto[]> {
    return this.configService.updateLanguages(dto);
  }
}
