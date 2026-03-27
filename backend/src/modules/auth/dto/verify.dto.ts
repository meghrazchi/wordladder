import { ApiProperty } from '@nestjs/swagger';
import { IsOptional, IsString, Matches } from 'class-validator';

export class VerifyEmailDto {
  @ApiProperty()
  @IsString()
  token!: string;

  @ApiProperty({ required: false, description: 'Guest id to convert guest progress into the account' })
  @IsOptional()
  @IsString()
  @Matches(/^g-[A-Za-z0-9-]+$/, { message: 'guestId must start with g-' })
  guestId?: string;
}

export class RefreshTokenDto {
  @ApiProperty()
  @IsString()
  refreshToken!: string;
}
