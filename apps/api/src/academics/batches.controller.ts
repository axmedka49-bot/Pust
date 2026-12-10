import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  ArrayMaxSize,
  ArrayNotEmpty,
  IsArray,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  ValidateIf,
} from 'class-validator';
import { Permission } from '@university-erp/shared';
import { Permissions } from '../common/decorators/permissions.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { BatchesService } from './batches.service';
import { MovementsService } from './movements.service';

class MembersDto {
  @IsArray()
  @ArrayNotEmpty()
  @ArrayMaxSize(1000)
  @IsUUID(undefined, { each: true })
  studentProfileIds: string[];
}

class AssignDto extends MembersDto {
  @IsOptional()
  @IsUUID()
  sectionId?: string;
}

class SectionDto extends MembersDto {
  /** Null removes the students from their section. */
  @ValidateIf((o) => o.sectionId !== null)
  @IsUUID()
  sectionId: string | null;
}

class RemoveDto extends MembersDto {
  @IsOptional()
  @IsString()
  @MaxLength(500)
  reason?: string;
}

class ImportDto {
  @IsArray()
  @ArrayNotEmpty()
  @ArrayMaxSize(1000)
  @IsString({ each: true })
  @MaxLength(60, { each: true })
  studentNumbers: string[];

  @IsOptional()
  @IsUUID()
  sectionId?: string;
}

@ApiTags('academics/batches')
@ApiBearerAuth()
@Controller('academics/batches/:id')
@Permissions(Permission.MANAGE_ACADEMIC)
export class BatchesController {
  constructor(
    private readonly batches: BatchesService,
    private readonly movements: MovementsService,
  ) {}

  @Get()
  detail(@Param('id', ParseUUIDPipe) id: string) {
    return this.batches.detail(id);
  }

  @Get('students')
  students(
    @Param('id', ParseUUIDPipe) id: string,
    @Query('search') search?: string,
    @Query('sectionId') sectionId?: string,
    @Query('page') page?: string,
  ) {
    return this.batches.students(id, { search, sectionId, page });
  }

  @Get('candidates')
  @ApiOperation({ summary: 'Students of the program who are in no batch' })
  candidates(
    @Param('id', ParseUUIDPipe) id: string,
    @Query('search') search?: string,
    @Query('page') page?: string,
  ) {
    return this.batches.candidates(id, { search, page });
  }

  @Post('students')
  assign(@Param('id', ParseUUIDPipe) id: string, @Body() dto: AssignDto, @CurrentUser('id') actorId: string) {
    return this.movements.assignBatch({ ...dto, batchId: id }, actorId);
  }

  @Post('students/section')
  setSection(@Param('id', ParseUUIDPipe) id: string, @Body() dto: SectionDto, @CurrentUser('id') actorId: string) {
    return this.movements.setSection(id, dto.studentProfileIds, dto.sectionId, actorId);
  }

  @Post('students/remove')
  remove(@Param('id', ParseUUIDPipe) id: string, @Body() dto: RemoveDto, @CurrentUser('id') actorId: string) {
    return this.movements.removeFromBatch(id, dto.studentProfileIds, dto.reason, actorId);
  }

  @Post('import')
  @ApiOperation({ summary: 'Assign students listed by student number' })
  import(@Param('id', ParseUUIDPipe) id: string, @Body() dto: ImportDto, @CurrentUser('id') actorId: string) {
    return this.batches.importStudents(id, dto.studentNumbers, dto.sectionId, actorId);
  }

  @Post('activate')
  activate(@Param('id', ParseUUIDPipe) id: string, @CurrentUser('id') actorId: string) {
    return this.batches.setStatus(id, 'ACTIVE', actorId);
  }

  @Post('close')
  close(@Param('id', ParseUUIDPipe) id: string, @CurrentUser('id') actorId: string) {
    return this.batches.setStatus(id, 'CLOSED', actorId);
  }
}
