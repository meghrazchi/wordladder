import { ApiProperty } from '@nestjs/swagger';

export class UserStatsDto {
  @ApiProperty()
  userId!: string;

  @ApiProperty()
  passed!: number;

  @ApiProperty()
  retried!: number;

  @ApiProperty()
  totalSeen!: number;
}
