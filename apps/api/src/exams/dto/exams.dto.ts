import { PartialType } from '@nestjs/swagger';
import {
  IsArray,
  IsDateString,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsObject,
  IsOptional,
  IsString,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';
import { ExamStatus, ExamType } from '@prisma/client';

export class CreateExamDto {
  @IsString()
  @IsNotEmpty()
  title!: string;

  @IsEnum(ExamType)
  type!: ExamType;

  @IsString()
  @IsNotEmpty()
  courseId!: string;

  @IsOptional()
  @IsString()
  semesterId?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  weightPct?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  maxMarks?: number;

  @IsOptional()
  @IsDateString()
  date?: string;

  @IsOptional()
  @IsEnum(ExamStatus)
  status?: ExamStatus;
}

export class UpdateExamDto extends PartialType(CreateExamDto) {}

export class EnterMarkItemDto {
  @IsString()
  @IsNotEmpty()
  studentProfileId!: string;

  @IsNumber()
  @Min(0)
  score!: number;

  @IsOptional()
  @IsString()
  remarks?: string;
}

export class EnterMarksDto {
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => EnterMarkItemDto)
  marks!: EnterMarkItemDto[];
}

export class ComputeGradesDto {
  @IsOptional()
  @IsString()
  courseId?: string;

  @IsOptional()
  @IsString()
  semesterId?: string;
}

export class ApproveGradesDto {
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  gradeIds?: string[];

  @IsOptional()
  @IsString()
  remarks?: string;
}

export class PublishResultsDto {
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  gradeIds?: string[];
}