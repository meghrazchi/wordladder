import { ApiProperty } from '@nestjs/swagger';
import { IsEmail, IsOptional, IsString, Matches, MinLength } from 'class-validator';

export class LoginDto {
  @ApiProperty()
  @IsEmail()
  email!: string;

  @ApiProperty()
  @IsString()
  @MinLength(8)
  password!: string;

  @ApiProperty({ required: false, description: 'Guest id to convert guest progress into the account' })
  @IsOptional()
  @IsString()
  @Matches(/^g-[A-Za-z0-9-]+$/, { message: 'guestId must start with g-' })
  guestId?: string;
}

export class GoogleLoginDto {
  @ApiProperty()
  @IsString()
  idToken!: string;

  @ApiProperty({ required: false, description: 'Guest id to convert guest progress into the account' })
  @IsOptional()
  @IsString()
  @Matches(/^g-[A-Za-z0-9-]+$/, { message: 'guestId must start with g-' })
  guestId?: string;
}
