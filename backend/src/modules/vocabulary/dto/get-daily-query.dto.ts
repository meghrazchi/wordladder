import { ApiPropertyOptional } from '@nestjs/swagger';
import { CEFRLevel } from '@prisma/client';
import {
  IsEnum,
  IsInt,
  IsOptional,
  IsPositive,
  Matches,
  IsString,
  Length,
} from 'class-validator';

export class GetDailyQueryDto {
  @ApiPropertyOptional({ enum: CEFRLevel, default: CEFRLevel.A1 })
  @IsOptional()
  @IsEnum(CEFRLevel)
  level?: CEFRLevel;

  @ApiPropertyOptional({ description: 'Limit number of returned cards', default: 24 })
  @IsOptional()
  @IsInt()
  @IsPositive()
  limit?: number;

  @ApiPropertyOptional({ description: 'User identifier to pull progress and settings' })
  @IsOptional()
  @Matches(/^g-[0-9a-fA-F-]{36}$|^[0-9a-fA-F-]{36}$/, {
    message: 'userId must be a UUID or guest id starting with g-',
  })
  userId?: string;

  @ApiPropertyOptional({ description: 'UI language for translations', example: 'en' })
  @IsOptional()
  @IsString()
  @Length(2, 5)
  lang?: string;

  @ApiPropertyOptional({ description: 'Learning language deck', example: 'de' })
  @IsOptional()
  @IsString()
  @Length(2, 5)
  learningLang?: string;

  @ApiPropertyOptional({ description: 'Optional vocabulary set filter', format: 'uuid' })
  @IsOptional()
  @Matches(/^[0-9a-fA-F-]{36}$/, {
    message: 'setId must be a UUID',
  })
  setId?: string;
}
