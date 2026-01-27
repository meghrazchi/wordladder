import { ApiProperty } from '@nestjs/swagger';

export class HealthStatusDto {
  @ApiProperty({ example: 'ok' })
  status!: 'ok' | 'degraded';

  @ApiProperty({ example: 12.43, description: 'Process uptime in seconds' })
  uptime!: number;

  @ApiProperty({ example: '2024-01-01T00:00:00.000Z' })
  timestamp!: string;

  @ApiProperty({
    example: { lastSeen: '2024-01-01T00:00:00.000Z' },
  })
  cache!: {
    lastSeen: string | null | undefined;
  };

  @ApiProperty({ example: { connected: true } })
  database!: {
    connected: boolean;
  };
}
