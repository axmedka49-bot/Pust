import { ArrayNotEmpty, IsArray, IsDateString, IsIn, IsInt, IsNotEmpty, IsNumber, IsOptional, IsString, Max, Min, ValidateNested, IsUUID, ValidateIf } from 'class-validator';
import { Type } from 'class-transformer';

export const ATTENDANCE_STATUSES = ['PRESENT', 'LATE', 'ABSENT', 'EXCUSED'] as const;
export type AttendanceStatusValue = (typeof ATTENDANCE_STATUSES)[number];

export class AttendanceEntryDto {
  @IsString()
  @IsNotEmpty()
  studentProfileId!: string;

  @IsIn(ATTENDANCE_STATUSES)
  status!: AttendanceStatusValue;
}

export class SaveAttendanceDto {
  @IsDateString()
  date!: string;

  /** Records only for students with a non-default status; everyone else is PRESENT. */
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => AttendanceEntryDto)
  records?: AttendanceEntryDto[];
}

export class GradeSubmissionPortalDto {
  @IsOptional()
  @IsInt()
  @Min(0)
  grade?: number;

  @IsOptional()
  @IsString()
  feedback?: string;
}

export class MarkEntryDto {
  @IsString()
  @IsNotEmpty()
  studentProfileId!: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  score?: number;

  @IsOptional()
  @IsString()
  remarks?: string;
}

export class SaveMarksPortalDto {
  @IsArray()
  @ArrayNotEmpty()
  @ValidateNested({ each: true })
  @Type(() => MarkEntryDto)
  marks!: MarkEntryDto[];
}

export class SendMessageDto {
  /** One student. Leave out to message a whole course and/or semester. */
  @IsOptional()
  @IsString()
  studentProfileId?: string;

  /** Everyone registered in this course (one of the lecturer's). */
  @IsOptional()
  @IsUUID()
  courseId?: string;

  /** Narrows to one semester; on its own, everyone across the lecturer's courses in it. */
  @IsOptional()
  @IsUUID()
  semesterId?: string;

  @IsOptional()
  @IsString()
  subject?: string;

  @IsString()
  @IsNotEmpty()
  body!: string;
}
export class ItemScoreDto {
  @IsUUID() itemId!: string;
  @IsUUID() studentProfileId!: string;
  // null clears the points.
  @ValidateIf((o) => o.score !== null) @IsNumber() @Min(0) score!: number | null;
}

export class SaveItemScoresDto {
  @IsArray()
  @ArrayNotEmpty()
  @ValidateNested({ each: true })
  @Type(() => ItemScoreDto)
  scores!: ItemScoreDto[];
}
