import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { AiConversationSessionStatus, CEFRLevel } from '@prisma/client';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

export class ConversationUserQueryDto {
  @ApiProperty()
  @IsString()
  userId!: string;
}

export class ConversationSessionsQueryDto extends ConversationUserQueryDto {
  @ApiPropertyOptional({ default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;

  @ApiPropertyOptional({ default: 20 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(50)
  limit?: number;
}

export class StartConversationSessionDto {
  @ApiProperty()
  @IsString()
  userId!: string;

  @ApiProperty({ enum: CEFRLevel })
  @IsEnum(CEFRLevel)
  level!: CEFRLevel;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MinLength(3)
  @MaxLength(240)
  scenario?: string;

  @ApiPropertyOptional({ default: 'en' })
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(10)
  lang?: string;

  @ApiPropertyOptional({ default: 'de' })
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(10)
  learningLang?: string;

  @ApiPropertyOptional({
    type: [String],
    description: 'Optional active deck words to guide the AI conversation',
    maxItems: 40,
  })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(40)
  @IsString({ each: true })
  @MinLength(1, { each: true })
  @MaxLength(80, { each: true })
  deckWords?: string[];
}

export class SendConversationMessageDto {
  @ApiProperty()
  @IsString()
  userId!: string;

  @ApiProperty({ minLength: 1, maxLength: 1000 })
  @IsString()
  @MinLength(1)
  @MaxLength(1000)
  message!: string;

  @ApiPropertyOptional({
    type: [String],
    description: 'Optional active deck words to guide the AI conversation',
    maxItems: 40,
  })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(40)
  @IsString({ each: true })
  @MinLength(1, { each: true })
  @MaxLength(80, { each: true })
  deckWords?: string[];
}

export class ConversationMessageDto {
  @ApiProperty()
  id!: string;

  @ApiProperty({ enum: ['USER', 'ASSISTANT'] })
  role!: 'USER' | 'ASSISTANT';

  @ApiProperty()
  content!: string;

  @ApiProperty()
  tokenCost!: number;

  @ApiProperty()
  createdAt!: string;
}

export class ConversationSessionDto {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  scenario!: string;

  @ApiProperty({ enum: CEFRLevel })
  level!: CEFRLevel;

  @ApiProperty()
  learningLanguageCode!: string;

  @ApiProperty()
  uiLanguageCode!: string;

  @ApiProperty({ enum: AiConversationSessionStatus })
  status!: AiConversationSessionStatus;

  @ApiProperty()
  totalTurns!: number;

  @ApiProperty()
  totalUserMessages!: number;

  @ApiProperty()
  totalAssistantMessages!: number;

  @ApiProperty()
  lastMessageAt!: string;

  @ApiProperty()
  startedAt!: string;

  @ApiPropertyOptional()
  latestMessage?: string;
}
