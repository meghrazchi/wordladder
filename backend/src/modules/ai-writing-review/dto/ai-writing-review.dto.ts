import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

export class WritingReviewUserQueryDto {
  @ApiProperty()
  @IsString()
  userId!: string;
}

export class WritingReviewHistoryQueryDto extends WritingReviewUserQueryDto {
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

export class ReviewWritingDto {
  @ApiProperty()
  @IsString()
  userId!: string;

  @ApiProperty({ minLength: 10, maxLength: 5000 })
  @IsString()
  @MinLength(10)
  @MaxLength(5000)
  text!: string;

  @ApiPropertyOptional({ default: 'en' })
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(10)
  lang?: string;
}

export class WritingReviewIssueDto {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  start!: number;

  @ApiProperty()
  end!: number;

  @ApiProperty()
  original!: string;

  @ApiProperty()
  replacement!: string;

  @ApiProperty()
  explanation!: string;

  @ApiProperty()
  category!: string;

  @ApiProperty()
  severity!: 'low' | 'medium' | 'high';
}

export class WritingReviewRecordDto {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  userId!: string;

  @ApiProperty()
  uiLanguageCode!: string;

  @ApiPropertyOptional()
  detectedLanguageCode?: string | null;

  @ApiProperty()
  sourceText!: string;

  @ApiProperty()
  correctedText!: string;

  @ApiPropertyOptional()
  feedbackSummary?: string | null;

  @ApiProperty()
  score!: number;

  @ApiProperty()
  issueCount!: number;

  @ApiProperty()
  pointsAwarded!: number;

  @ApiProperty()
  tokenCost!: number;

  @ApiPropertyOptional()
  model?: string | null;

  @ApiProperty()
  createdAt!: string;
}
