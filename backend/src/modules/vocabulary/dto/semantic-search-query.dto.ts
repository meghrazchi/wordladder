import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { CEFRLevel } from '@prisma/client';
import { Type } from 'class-transformer';
import {
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

export class SemanticSearchQueryDto {
  @ApiProperty({ minLength: 2, maxLength: 120 })
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  q!: string;

  @ApiPropertyOptional({ enum: CEFRLevel })
  @IsOptional()
  @IsEnum(CEFRLevel)
  level?: CEFRLevel;

  @ApiPropertyOptional({ default: 'de' })
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(10)
  learningLang?: string;

  @ApiPropertyOptional({ default: 'en' })
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(10)
  lang?: string;

  @ApiPropertyOptional({ default: 20, minimum: 1, maximum: 50 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(50)
  limit?: number;
}
