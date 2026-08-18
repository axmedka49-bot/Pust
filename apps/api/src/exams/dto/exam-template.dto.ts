import { PartialType } from '@nestjs/swagger';
import { IsBoolean, IsEnum, IsInt, IsNotEmpty, IsNumber, IsOptional, IsString, Max, Min } from 'class-validator';
import { ExamType } from '@prisma/client';

export class CreateExamTemplateDto {
  @IsEnum(ExamType)
  type!: ExamType;

  @IsString()
  @IsNotEmpty()
  label!: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsInt()
  @Min(1)
  @Max(1000)
  maxMarks!: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  weightPct?: number;

  @IsOptional()
  @IsBoolean()
  active?: boolean;
}

export class UpdateExamTemplateDto extends PartialType(CreateExamTemplateDto) {}