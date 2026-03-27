import { ApiProperty } from '@nestjs/swagger';
import { CEFRLevel } from '@prisma/client';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  Max,
  Min,
} from 'class-validator';

export class FeaturedSetDto {
  @ApiProperty()
  @IsString()
  id!: string;

  @ApiProperty()
  @IsString()
  name!: string;

  @ApiProperty()
  @IsString()
  slug!: string;

  @ApiProperty()
  @IsString()
  languageCode!: string;

  @ApiProperty({ required: false, nullable: true })
  levelHint!: string | null;

  @ApiProperty({ required: false, nullable: true })
  description!: string | null;

  @ApiProperty()
  @IsInt()
  itemCount!: number;
}

export class StudyConfigDto {
  @ApiProperty({ enum: CEFRLevel, isArray: true })
  @IsArray()
  @ArrayMinSize(1)
  @IsEnum(CEFRLevel, { each: true })
  enabledLevels!: CEFRLevel[];

  @ApiProperty({ enum: CEFRLevel })
  @IsEnum(CEFRLevel)
  guestLevel!: CEFRLevel;

  @ApiProperty({ minimum: 1, maximum: 50 })
  @IsInt()
  @Min(1)
  @Max(50)
  guestDailyNewWords!: number;

  @ApiProperty({ minimum: 1, maximum: 50 })
  @IsInt()
  @Min(1)
  @Max(50)
  defaultDailyNewWords!: number;

  @ApiProperty({ minimum: 1, maximum: 50 })
  @IsInt()
  @Min(1)
  @Max(50)
  maxDailyNewWords!: number;

  @ApiProperty({ minimum: 1, maximum: 200 })
  @IsInt()
  @Min(1)
  @Max(200)
  defaultDailyReviewLimit!: number;

  @ApiProperty({ minimum: 1, maximum: 200 })
  @IsInt()
  @Min(1)
  @Max(200)
  maxDailyReviewLimit!: number;

  @ApiProperty({ minimum: 1, maximum: 1440 })
  @IsInt()
  @Min(1)
  @Max(1440)
  retryDelayMinutes!: number;

  @ApiProperty({ type: [Number] })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(8)
  @IsInt({ each: true })
  @Min(1, { each: true })
  @Max(365, { each: true })
  passCadenceDays!: number[];

  @ApiProperty({ type: [String] })
  @IsArray()
  @IsString({ each: true })
  featuredSetIds!: string[];

  @ApiProperty({ type: [FeaturedSetDto] })
  featuredSets!: FeaturedSetDto[];
}

export class UpdateStudyConfigDto {
  @ApiProperty({ enum: CEFRLevel, isArray: true })
  @IsArray()
  @ArrayMinSize(1)
  @IsEnum(CEFRLevel, { each: true })
  enabledLevels!: CEFRLevel[];

  @ApiProperty({ minimum: 1, maximum: 50 })
  @IsInt()
  @Min(1)
  @Max(50)
  guestDailyNewWords!: number;

  @ApiProperty({ minimum: 1, maximum: 50 })
  @IsInt()
  @Min(1)
  @Max(50)
  defaultDailyNewWords!: number;

  @ApiProperty({ minimum: 1, maximum: 50 })
  @IsInt()
  @Min(1)
  @Max(50)
  maxDailyNewWords!: number;

  @ApiProperty({ minimum: 1, maximum: 200 })
  @IsInt()
  @Min(1)
  @Max(200)
  defaultDailyReviewLimit!: number;

  @ApiProperty({ minimum: 1, maximum: 200 })
  @IsInt()
  @Min(1)
  @Max(200)
  maxDailyReviewLimit!: number;

  @ApiProperty({ minimum: 1, maximum: 1440 })
  @IsInt()
  @Min(1)
  @Max(1440)
  retryDelayMinutes!: number;

  @ApiProperty({ type: [Number] })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(8)
  @IsInt({ each: true })
  @Min(1, { each: true })
  @Max(365, { each: true })
  passCadenceDays!: number[];

  @ApiProperty({ type: [String] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  featuredSetIds?: string[];
}
