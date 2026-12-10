import { ArrayNotEmpty, IsArray, IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';

class MoveStudentsDto {
  @IsArray()
  @ArrayNotEmpty()
  @IsUUID(undefined, { each: true })
  studentProfileIds: string[];

  @IsOptional()
  @IsString()
  @MaxLength(500)
  reason?: string;
}

export class ChangeShiftDto extends MoveStudentsDto {
  @IsUUID()
  shiftId: string;
}

export class AssignBatchDto extends MoveStudentsDto {
  @IsUUID()
  batchId: string;

  @IsOptional()
  @IsUUID()
  sectionId?: string;
}

export class MoveSemesterDto extends MoveStudentsDto {
  @IsUUID()
  fromSemesterId: string;

  @IsUUID()
  toSemesterId: string;
}
