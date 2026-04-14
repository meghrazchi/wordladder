import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { RewardTransactionSource, RewardTransactionType } from '@prisma/client';
import { Type } from 'class-transformer';
import { IsInt, IsOptional, IsString, Max, Min } from 'class-validator';

export class WalletQueryDto {
  @ApiProperty()
  @IsString()
  userId!: string;
}

export class WalletHistoryQueryDto extends WalletQueryDto {
  @ApiPropertyOptional({ default: 20 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number;
}

export class SpendAiTokensDto {
  @ApiProperty()
  @IsString()
  userId!: string;

  @ApiProperty({ minimum: 1, maximum: 500 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(500)
  tokens!: number;

  @ApiPropertyOptional({ description: 'Feature key using AI tokens' })
  @IsOptional()
  @IsString()
  featureKey?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  note?: string;
}

export class RewardWalletDto {
  @ApiProperty()
  userId!: string;

  @ApiProperty()
  activityPoints!: number;

  @ApiProperty()
  aiTokens!: number;

  @ApiProperty()
  pointsPerBonusCycle!: number;

  @ApiProperty()
  bonusTokensPerCycle!: number;

  @ApiProperty()
  pointsToNextBonus!: number;

  @ApiProperty()
  nextBonusAtPoints!: number;

  @ApiProperty()
  lifetimePoints!: number;

  @ApiProperty()
  lifetimeBonusTokens!: number;

  @ApiProperty()
  lifetimeAdminGrantedTokens!: number;

  @ApiProperty()
  lifetimeSpentTokens!: number;
}

export class RewardTransactionDto {
  @ApiProperty()
  id!: string;

  @ApiProperty({ enum: RewardTransactionType })
  type!: RewardTransactionType;

  @ApiProperty({ enum: RewardTransactionSource })
  source!: RewardTransactionSource;

  @ApiProperty()
  pointsDelta!: number;

  @ApiProperty()
  tokensDelta!: number;

  @ApiPropertyOptional()
  note?: string | null;

  @ApiProperty()
  createdAt!: string;
}
