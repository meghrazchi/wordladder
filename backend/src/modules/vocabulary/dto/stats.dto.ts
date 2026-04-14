import { ApiProperty } from '@nestjs/swagger';

export class StatsBadgeDto {
  @ApiProperty()
  key!: string;

  @ApiProperty()
  title!: string;

  @ApiProperty()
  description!: string;

  @ApiProperty()
  earned!: boolean;

  @ApiProperty()
  progress!: number;

  @ApiProperty()
  target!: number;
}

export class UserStatsDto {
  @ApiProperty()
  userId!: string;

  @ApiProperty()
  passed!: number;

  @ApiProperty()
  retried!: number;

  @ApiProperty()
  totalSeen!: number;

  @ApiProperty()
  totalReviews!: number;

  @ApiProperty()
  currentStreak!: number;

  @ApiProperty()
  longestStreak!: number;

  @ApiProperty()
  activeDaysThisWeek!: number;

  @ApiProperty()
  weeklyTarget!: number;

  @ApiProperty()
  weeklyCompleted!: number;

  @ApiProperty()
  weeklyRemaining!: number;

  @ApiProperty()
  weeklyCompletionRate!: number;

  @ApiProperty({ required: false })
  lastActiveDate?: string;

  @ApiProperty({ type: [StatsBadgeDto] })
  badges!: StatsBadgeDto[];

  @ApiProperty()
  activityPoints!: number;

  @ApiProperty()
  aiTokens!: number;

  @ApiProperty()
  pointsToNextBonus!: number;

  @ApiProperty()
  nextBonusAtPoints!: number;

  @ApiProperty()
  pointsPerBonusCycle!: number;

  @ApiProperty()
  bonusTokensPerCycle!: number;
}
