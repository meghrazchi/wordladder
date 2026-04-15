import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Query,
} from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Public } from '../../common/decorators/public.decorator';
import {
  ReviewWritingDto,
  WritingReviewRecordDto,
  WritingReviewHistoryQueryDto,
  WritingReviewUserQueryDto,
} from './dto/ai-writing-review.dto';
import { AiWritingReviewService } from './ai-writing-review.service';

@ApiTags('ai-writing-review')
@Controller('ai-writing-review')
export class AiWritingReviewController {
  constructor(private readonly aiWritingReviewService: AiWritingReviewService) {}

  @Public()
  @Post('review')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Review writing text with AI and return corrections' })
  @ApiOkResponse({ type: WritingReviewRecordDto })
  review(@Body() dto: ReviewWritingDto) {
    return this.aiWritingReviewService.reviewWriting(dto);
  }

  @Public()
  @Get('history')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'List writing review history for one user' })
  listHistory(@Query() query: WritingReviewHistoryQueryDto) {
    return this.aiWritingReviewService.listHistory(query.userId, query.page, query.limit);
  }

  @Public()
  @Get(':reviewId')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Get one writing review result' })
  getReview(@Param('reviewId') reviewId: string, @Query() query: WritingReviewUserQueryDto) {
    return this.aiWritingReviewService.getReview(reviewId, query.userId);
  }
}
