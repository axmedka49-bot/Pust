import { Type } from 'class-transformer';
import {
  ArrayNotEmpty,
  IsArray,
  IsBoolean,
  IsDateString,
  IsIn,
  IsInt,
  IsNumber,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateIf,
  ValidateNested,
} from 'class-validator';

export class SheetItemScoreDto {
  @IsUUID() itemId!: string;
  // null clears the points.
  @ValidateIf((o) => o.score !== null) @IsNumber() @Min(0) score!: number | null;
}

export class SheetMarkDto {
  @IsUUID() studentProfileId!: string;
  // null clears a mark; leaving the field out keeps it.
  @IsOptional() @IsNumber() @Min(0) assessment?: number | null;
  @IsOptional() @IsNumber() @Min(0) midterm?: number | null;
  @IsOptional() @IsNumber() @Min(0) final?: number | null;
  // Marks of any part by its key, for parts added by the office. Values are numbers or null.
  @IsOptional() @IsObject() scores?: Record<string, number | null>;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => SheetItemScoreDto)
  items?: SheetItemScoreDto[];
}

export class SaveSheetDto {
  @IsUUID() semesterId!: string;

  @IsArray()
  @ArrayNotEmpty()
  @ValidateNested({ each: true })
  @Type(() => SheetMarkDto)
  marks!: SheetMarkDto[];

  @IsOptional() @IsString() midtermDate?: string;
  @IsOptional() @IsString() finalDate?: string;
  // Exam dates by part key; an empty string clears one.
  @IsOptional() @IsObject() dates?: Record<string, string>;
}

export class AssessmentItemDto {
  @IsUUID() semesterId!: string;
  @IsString() @MinLength(1) @MaxLength(60) name!: string;
  @IsNumber() @Min(0.5) @Max(100) maxMarks!: number;
}

export class ComponentInputDto {
  // Left out for a new one.
  @IsOptional() @IsUUID() id?: string;
  @IsString() @MinLength(1) @MaxLength(40) label!: string;
  @IsInt() @Min(0) @Max(100) weight!: number;
  @IsBoolean() active!: boolean;
}

export class SaveComponentsDto {
  @IsArray()
  @ArrayNotEmpty()
  @ValidateNested({ each: true })
  @Type(() => ComponentInputDto)
  components!: ComponentInputDto[];

  // null removes the limit; leaving the field out keeps it.
  @IsOptional() @IsInt() @Min(0) @Max(100) supplementaryCap?: number | null;
}

export class ResultChangeDto {
  @IsUUID() resultId!: string;
  @IsIn(['CORRECTION', 'SUPPLEMENTARY']) kind!: 'CORRECTION' | 'SUPPLEMENTARY';
  // A supplementary exam replaces the final mark only; a correction may change any part.
  @IsOptional() @IsNumber() @Min(0) assessment?: number;
  @IsOptional() @IsNumber() @Min(0) midterm?: number;
  @IsOptional() @IsNumber() @Min(0) final?: number;
  // Any part by its key, for parts added by the office.
  @IsOptional() @IsObject() scores?: Record<string, number>;
  @IsString() @MinLength(3) @MaxLength(500) reason!: string;
  @IsOptional() @IsDateString() examDate?: string;
}
