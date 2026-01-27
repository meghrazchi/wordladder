import { ApiProperty } from '@nestjs/swagger';
import { ReviewOutcome } from '@prisma/client';
import { IsEnum, IsOptional, IsUUID, Matches } from 'class-validator';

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
}
