import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  MinLength,
} from 'class-validator';

export class CreateSessionDto {
  @ApiProperty({
    description: 'Notes about the current ladder attempt',
    minLength: 6,
    maxLength: 500,
  })
  @IsString()
  @MinLength(6)
  @MaxLength(500)
  note!: string;

  @ApiPropertyOptional({
    description: 'Optional user id that owns the session',
  })
  @IsOptional()
  @IsUUID()
  userId?: string;
}
