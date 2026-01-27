import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsArray, IsBoolean, IsString, ValidateNested } from 'class-validator';

export class LanguageDto {
  @ApiProperty({ example: 'en' })
  code!: string;

  @ApiProperty({ example: 'English' })
  label!: string;

  @ApiProperty({ example: true })
  active!: boolean;
}

export class LanguageUpdateItemDto {
  @IsString()
  code!: string;

  @IsBoolean()
  active!: boolean;
}

export class UpdateLanguagesDto {
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => LanguageUpdateItemDto)
  languages!: LanguageUpdateItemDto[];
}
