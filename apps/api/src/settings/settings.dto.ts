import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString, Matches, MaxLength } from 'class-validator';

export class UpdateSettingsDto {
  @ApiPropertyOptional({ example: 'Pabna University of Science and Technology' })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  universityName?: string;

  @ApiPropertyOptional({ example: 'PUST' })
  @IsOptional()
  @IsString()
  @MaxLength(20)
  shortName?: string;

  @ApiPropertyOptional({ example: 'University ERP' })
  @IsOptional()
  @IsString()
  @MaxLength(60)
  systemTitle?: string;

  @ApiPropertyOptional({ example: '#1450d2' })
  @IsOptional()
  @Matches(/^#[0-9a-fA-F]{6}$/, { message: 'primaryColor must be a hex colour like #1450d2' })
  primaryColor?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(300)
  address?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(40)
  phone?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateEmailOrEmpty()
  email?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(200)
  website?: string;

  @ApiPropertyOptional({ example: '$' })
  @IsOptional()
  @IsString()
  @MaxLength(6)
  currencySymbol?: string;
}

/** An email address, or an empty string to clear it. */
function ValidateEmailOrEmpty() {
  return (target: object, key: string) => {
    Matches(/^$|^[^\s@]+@[^\s@]+\.[^\s@]+$/, { message: 'email must be a valid email address' })(target, key);
  };
}
