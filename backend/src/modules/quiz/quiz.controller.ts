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
  FinishQuizDto,
  QuizAttemptQueryDto,
  QuizHistoryQueryDto,
  QuizLimitQueryDto,
  StartQuizDto,
} from './dto/quiz.dto';
import { QuizService } from './quiz.service';

@ApiTags('quizzes')
@Controller('quizzes')
export class QuizController {
  constructor(private readonly quizService: QuizService) {}

  @Public()
  @Post('start')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Start a new quiz attempt' })
  @ApiOkResponse({ description: 'Quiz created with randomized questions' })
  start(@Body() dto: StartQuizDto) {
    return this.quizService.startQuiz(dto);
  }

  @Public()
  @Post(':attemptId/finish')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Submit and finalize a quiz attempt' })
  @ApiOkResponse({ description: 'Quiz scored and stored' })
  finish(@Param('attemptId') attemptId: string, @Body() dto: FinishQuizDto) {
    return this.quizService.finishQuiz(attemptId, dto);
  }

  @Public()
  @Get('history')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Get quiz history for a user' })
  history(@Query() query: QuizHistoryQueryDto) {
    return this.quizService.getHistory(query);
  }

  @Public()
  @Get('limit')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Get today quiz usage limit for a user' })
  limit(@Query() query: QuizLimitQueryDto) {
    return this.quizService.getLimit(query);
  }

  @Public()
  @Get(':attemptId')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Get one quiz attempt details for a user' })
  getAttempt(@Param('attemptId') attemptId: string, @Query() query: QuizAttemptQueryDto) {
    return this.quizService.getAttempt(attemptId, query.userId);
  }
}
