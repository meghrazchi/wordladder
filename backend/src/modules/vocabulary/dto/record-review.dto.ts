import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { ReviewOutcome } from '@prisma/client';
import { IsEnum, IsOptional, IsString, IsUUID, Matches, MaxLength } from 'class-validator';

export class RecordReviewDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  vocabularyId!: string;

  @ApiProperty({ enum: ReviewOutcome })
  @IsEnum(ReviewOutcome)
  outcome!: ReviewOutcome;

  @ApiProperty({ format: 'uuid', required: false })
  @IsOptional()
  @Matches(/^g-[0-9a-fA-F-]{36}$|^[0-9a-fA-F-]{36}$/, {
    message: 'userId must be a UUID or guest id starting with g-',
  })
  userId?: string;

  @ApiPropertyOptional({ description: 'UI language code used by the learner', example: 'en' })
  @IsOptional()
  @IsString()
  @MaxLength(10)
  lang?: string;

  @ApiPropertyOptional({ description: 'Learning language code for the reviewed deck', example: 'de' })
  @IsOptional()
  @IsString()
  @MaxLength(10)
  learningLang?: string;
}
