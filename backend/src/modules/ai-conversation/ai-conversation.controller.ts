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
  ConversationSessionDto,
  ConversationSessionsQueryDto,
  ConversationUserQueryDto,
  SendConversationMessageDto,
  StartConversationSessionDto,
} from './dto/ai-conversation.dto';
import { AiConversationService } from './ai-conversation.service';

@ApiTags('ai-conversation')
@Controller('ai-conversation')
export class AiConversationController {
  constructor(private readonly aiConversationService: AiConversationService) {}

  @Public()
  @Post('sessions/start')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Start a new AI conversation session' })
  @ApiOkResponse({ type: ConversationSessionDto })
  start(@Body() dto: StartConversationSessionDto) {
    return this.aiConversationService.startSession(dto);
  }

  @Public()
  @Post('sessions/:sessionId/message')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Send a user message and receive AI reply' })
  sendMessage(@Param('sessionId') sessionId: string, @Body() dto: SendConversationMessageDto) {
    return this.aiConversationService.sendMessage(sessionId, dto);
  }

  @Public()
  @Get('sessions')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'List AI conversation sessions for one user' })
  listSessions(@Query() query: ConversationSessionsQueryDto) {
    return this.aiConversationService.listSessions(query.userId, query.page, query.limit);
  }

  @Public()
  @Get('sessions/:sessionId')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Get one AI conversation session with full messages' })
  getSession(@Param('sessionId') sessionId: string, @Query() query: ConversationUserQueryDto) {
    return this.aiConversationService.getSession(sessionId, query.userId);
  }

  @Public()
  @Post('sessions/:sessionId/close')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Close an AI conversation session' })
  closeSession(@Param('sessionId') sessionId: string, @Body() dto: ConversationUserQueryDto) {
    return this.aiConversationService.closeSession(sessionId, dto.userId);
  }
}
