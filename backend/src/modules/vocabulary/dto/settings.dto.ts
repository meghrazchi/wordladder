import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { CEFRLevel } from '@prisma/client';
import { IsBoolean, IsEnum, IsInt, IsOptional, IsUUID, Max, Min } from 'class-validator';

export class StudySettingsDto {
  @ApiProperty({ enum: CEFRLevel })
  @IsEnum(CEFRLevel)
  preferredLevel!: CEFRLevel;

  @ApiProperty({ minimum: 1, maximum: 50 })
  @IsInt()
  @Min(1)
  @Max(50)
  dailyNewWords!: number;

  @ApiProperty({ minimum: 1, maximum: 200 })
  @IsInt()
  @Min(1)
  @Max(200)
  dailyReviewLimit!: number;

  @ApiProperty({ minimum: 1, maximum: 1400 })
  @IsInt()
  @Min(1)
  @Max(1400)
  weeklyReviewGoal!: number;

  @ApiProperty()
  @IsBoolean()
  notificationsEnabled!: boolean;
}

export class GetSettingsQueryDto {
  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  userId?: string;

  @ApiPropertyOptional({ enum: CEFRLevel })
  @IsOptional()
  @IsEnum(CEFRLevel)
  preferredLevel?: CEFRLevel;
}

export class UpsertSettingsDto extends StudySettingsDto {
  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  userId?: string;
}
