import { PartialType } from '@nestjs/swagger';
import {
  IsArray,
  IsBoolean,
  IsDateString,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';

export class AssignmentQuestionOptionInputDto {
  @IsString()
  @IsNotEmpty()
  text!: string;

  @IsOptional()
  @IsBoolean()
  isCorrect?: boolean;
}

export class AssignmentQuestionInputDto {
  @IsString()
  @IsNotEmpty()
  prompt!: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  points?: number;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => AssignmentQuestionOptionInputDto)
  options?: AssignmentQuestionOptionInputDto[];
}

export class CreateAssignmentDto {
  @IsString()
  @IsNotEmpty()
  title!: string;

  @IsString()
  @IsNotEmpty()
  courseId!: string;

  @IsOptional()
  @IsString()
  semesterId?: string;

  @IsOptional()
  @IsString()
  class?: string;

  @IsOptional()
  @IsIn(['DIRECT', 'MCQ'])
  type?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsDateString()
  dueAt!: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  maxMarks?: number;

  @IsOptional()
  @IsBoolean()
  published?: boolean;

  @IsOptional()
  @IsBoolean()
  allowLate?: boolean;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  weightPct?: number;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => AssignmentQuestionInputDto)
  questions?: AssignmentQuestionInputDto[];
}

export class UpdateAssignmentDto extends PartialType(CreateAssignmentDto) {}

export class CreateRubricCriterionDto {
  @IsString()
  @IsNotEmpty()
  title!: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsInt()
  @Min(0)
  maxScore!: number;

  @IsOptional()
  @IsInt()
  order?: number;
}

export class UpdateRubricCriterionDto extends PartialType(CreateRubricCriterionDto) {}

export class BulkRubricDto {
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CreateRubricCriterionDto)
  criteria!: CreateRubricCriterionDto[];
}

export class GradeSubmissionDto {
  @IsOptional()
  @IsInt()
  @Min(0)
  grade?: number;

  @IsOptional()
  @IsString()
  feedback?: string;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => RubricScoreDto)
  rubricScores?: RubricScoreDto[];
}

export class RubricScoreDto {
  @IsString()
  @IsNotEmpty()
  criterionId!: string;

  @IsNumber()
  @Min(0)
  score!: number;

  @IsOptional()
  @IsString()
  comment?: string;
}

export class SubmitAssignmentDto {
  @IsOptional()
  @IsString()
  content?: string;
}