import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { CEFRLevel, PosTag, ReviewOutcome, StudyStatus } from '@prisma/client';
import { StudySettingsDto } from './settings.dto';

export class VocabularyProgressDto {
  @ApiProperty({ enum: StudyStatus })
  status!: StudyStatus;

  @ApiPropertyOptional({ format: 'date-time' })
  lastSeenAt?: string;

  @ApiPropertyOptional({ format: 'date-time' })
  nextReviewAt?: string;

  @ApiPropertyOptional({ enum: ReviewOutcome })
  reviewOutcome?: ReviewOutcome;

  @ApiProperty()
  visits!: number;
}

export class VocabularyCardDto {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  rank!: number;

  @ApiProperty()
  word!: string;

  @ApiProperty()
  lemma!: string;

  @ApiProperty({ enum: PosTag })
  pos!: PosTag;

  @ApiPropertyOptional()
  pronunciation?: string | null;

  @ApiPropertyOptional()
  grammar?: string | null;

  @ApiPropertyOptional({ description: 'Example sentence in the source/learning language' })
  example?: string | null;

  @ApiProperty({ enum: CEFRLevel })
  level!: CEFRLevel;

  @ApiPropertyOptional()
  notes?: string | null;

  @ApiProperty()
  languageCode!: string;

  @ApiPropertyOptional({ description: 'Translated definition in requested language' })
  translation?: string | null;

  @ApiPropertyOptional({ type: VocabularyProgressDto })
  progress?: VocabularyProgressDto;
}

export class StudyScheduleDto {
  @ApiProperty()
  month!: number;

  @ApiProperty()
  day!: number;

  @ApiProperty({ enum: CEFRLevel })
  level!: CEFRLevel;

  @ApiProperty()
  total!: number;

  @ApiProperty()
  due!: number;
}

export class DailyStudyResponseDto {
  @ApiProperty({ type: () => [VocabularyCardDto] })
  cards!: VocabularyCardDto[];

  @ApiProperty({ type: () => [VocabularyCardDto] })
  due!: VocabularyCardDto[];

  @ApiProperty({ type: StudyScheduleDto })
  schedule!: StudyScheduleDto;

  @ApiPropertyOptional({ type: () => StudySettingsDto })
  settings?: StudySettingsDto;

  @ApiPropertyOptional({ description: 'True when the caller is in guest mode' })
  isGuest?: boolean;

  @ApiPropertyOptional({ description: 'True when registration/login is required to see more content' })
  registrationRequired?: boolean;

  @ApiPropertyOptional({ description: 'Reason why registration is required' })
  registrationReason?: string;

  @ApiPropertyOptional({ description: 'Maximum cards allowed for this requester today' })
  dailyLimit?: number;

  @ApiPropertyOptional({ description: 'Number of cards returned after applying limits' })
  returnedCount?: number;
}
