import { Controller, Get, HttpCode, HttpStatus } from '@nestjs/common';
import { ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { Public } from '../../common/decorators/public.decorator';
import { SkipRateLimit } from '../../common/decorators/rate-limit.decorator';
import { HealthStatusDto } from './dto/health-status.dto';
import { HealthService } from './health.service';

@ApiTags('health')
@Controller('health')
export class HealthController {
  constructor(private readonly healthService: HealthService) {}

  @Public()
  @SkipRateLimit()
  @Get()
  @HttpCode(HttpStatus.OK)
  @ApiOkResponse({ type: HealthStatusDto })
  getHealth(): Promise<HealthStatusDto> {
    return this.healthService.getStatus();
  }
}
