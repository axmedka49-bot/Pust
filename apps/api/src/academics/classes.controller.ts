import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { ArrayMaxSize, ArrayNotEmpty, IsArray, IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';
import { Permission } from '@university-erp/shared';
import { Permissions } from '../common/decorators/permissions.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { ClassesService, ClassFilters } from './classes.service';

class StudentsDto {
  @IsArray()
  @ArrayNotEmpty()
  @ArrayMaxSize(1000)
  @IsUUID(undefined, { each: true })
  studentProfileIds: string[];
}

class RemoveStudentsDto extends StudentsDto {
  @IsOptional()
  @IsString()
  @MaxLength(500)
  reason?: string;
}

class TransferDto extends RemoveStudentsDto {
  @IsUUID()
  targetId: string;
}

@ApiTags('academics/classes')
@ApiBearerAuth()
@Controller('academics/classes')
@Permissions(Permission.MANAGE_ACADEMIC)
export class ClassesController {
  constructor(private readonly classes: ClassesService) {}

  @Get()
  list(@Query() query: ClassFilters) {
    return this.classes.list(query);
  }

  @Get(':id')
  detail(@Param('id', ParseUUIDPipe) id: string) {
    return this.classes.detail(id);
  }

  @Get(':id/students')
  students(@Param('id', ParseUUIDPipe) id: string, @Query('search') search?: string, @Query('page') page?: string) {
    return this.classes.students(id, { search, page });
  }

  @Get(':id/candidates')
  candidates(@Param('id', ParseUUIDPipe) id: string, @Query('search') search?: string, @Query('page') page?: string) {
    return this.classes.candidates(id, { search, page });
  }

  @Post(':id/students')
  assign(@Param('id', ParseUUIDPipe) id: string, @Body() dto: StudentsDto, @CurrentUser('id') actorId: string) {
    return this.classes.assign(id, dto.studentProfileIds, actorId);
  }

  @Post(':id/students/transfer')
  transfer(@Param('id', ParseUUIDPipe) id: string, @Body() dto: TransferDto, @CurrentUser('id') actorId: string) {
    return this.classes.transfer(id, dto.studentProfileIds, dto.targetId, dto.reason, actorId);
  }

  @Post(':id/students/remove')
  remove(@Param('id', ParseUUIDPipe) id: string, @Body() dto: RemoveStudentsDto, @CurrentUser('id') actorId: string) {
    return this.classes.remove(id, dto.studentProfileIds, dto.reason, actorId);
  }
}
