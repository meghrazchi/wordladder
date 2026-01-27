import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
} from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CreateSessionDto } from './dto/create-session.dto';
import { SessionDto } from './dto/session.dto';
import { SessionsService } from './sessions.service';

@ApiTags('sessions')
@Controller('sessions')
export class SessionsController {
  constructor(private readonly sessionsService: SessionsService) {}

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Create a new game session' })
  @ApiOkResponse({ type: SessionDto })
  create(@Body() dto: CreateSessionDto): Promise<SessionDto> {
    return this.sessionsService.create(dto);
  }

  @Get()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'List recent sessions' })
  @ApiOkResponse({ type: [SessionDto] })
  findRecent(): Promise<SessionDto[]> {
    return this.sessionsService.findRecent();
  }
}
