import { Body, Controller, Get, HttpCode, HttpStatus, Post, Query } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Public } from '../../common/decorators/public.decorator';
import { GetDailyQueryDto } from './dto/get-daily-query.dto';
import { RecordReviewDto } from './dto/record-review.dto';
import { GetSettingsQueryDto, StudySettingsDto, UpsertSettingsDto } from './dto/settings.dto';
import { DailyStudyResponseDto, VocabularyProgressDto } from './dto/vocabulary-card.dto';
import { UserStatsDto } from './dto/stats.dto';
import { SemanticSearchQueryDto } from './dto/semantic-search-query.dto';
import { VocabularyService } from './vocabulary.service';

@ApiTags('vocabulary')
@Controller('vocabulary')
export class VocabularyController {
  constructor(private readonly vocabularyService: VocabularyService) {}

  @Public()
  @Get('daily')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Fetch daily vocabulary cards filtered by level and day' })
  @ApiOkResponse({ type: DailyStudyResponseDto })
  getDaily(@Query() query: GetDailyQueryDto): Promise<DailyStudyResponseDto> {
    return this.vocabularyService.getDaily(query);
  }

  @Public()
  @Post('review')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Record study outcome for a vocabulary card' })
  @ApiOkResponse({ type: VocabularyProgressDto })
  recordReview(@Body() dto: RecordReviewDto): Promise<VocabularyProgressDto> {
    return this.vocabularyService.recordReview(dto);
  }

  @Public()
  @Get('settings')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Read study settings (requires logged-in user)' })
  @ApiOkResponse({ type: StudySettingsDto })
  getSettings(@Query() query: GetSettingsQueryDto): Promise<StudySettingsDto> {
    return this.vocabularyService.getSettings(query);
  }

  @Public()
  @Post('settings')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Create or update study settings (requires logged-in user)' })
  @ApiOkResponse({ type: StudySettingsDto })
  upsertSettings(@Body() dto: UpsertSettingsDto): Promise<StudySettingsDto> {
    return this.vocabularyService.upsertSettings(dto);
  }

  @Public()
  @Get('stats')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Get simple study statistics for a user' })
  @ApiOkResponse({ type: UserStatsDto })
  getStats(
    @Query('userId') userId: string,
    @Query('timezone') timezone?: string,
  ): Promise<UserStatsDto> {
    return this.vocabularyService.getUserStats(userId, timezone);
  }

  @Public()
  @Get('semantic-search')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Semantic vocabulary search with hybrid keyword fallback' })
  semanticSearch(@Query() query: SemanticSearchQueryDto) {
    return this.vocabularyService.semanticSearch(query);
  }
}
