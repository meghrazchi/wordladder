import { Body, Controller, Get, HttpCode, HttpStatus, Post, Query } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Public } from '../../common/decorators/public.decorator';
import {
  RewardWalletDto,
  SpendAiTokensDto,
  WalletHistoryQueryDto,
  WalletQueryDto,
} from './dto/rewards.dto';
import { RewardsService } from './rewards.service';

@ApiTags('rewards')
@Controller('rewards')
export class RewardsController {
  constructor(private readonly rewardsService: RewardsService) {}

  @Public()
  @Get('wallet')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Get AI wallet balance and activity points for a user' })
  @ApiOkResponse({ type: RewardWalletDto })
  wallet(@Query() query: WalletQueryDto) {
    return this.rewardsService.getWallet(query.userId);
  }

  @Public()
  @Get('wallet/history')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Get latest AI wallet transactions for a user' })
  history(@Query() query: WalletHistoryQueryDto) {
    return this.rewardsService.getHistory(query.userId, query.limit);
  }

  @Public()
  @Post('spend')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Spend AI tokens for a user feature usage' })
  spend(@Body() dto: SpendAiTokensDto) {
    return this.rewardsService.spendTokens(dto.userId, dto.tokens, dto.featureKey, dto.note);
  }
}
