import { Body, Controller, Delete, Get, Param, ParseIntPipe, ParseUUIDPipe, Patch, Post, Put } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ArrayUnique, IsArray, IsBoolean, IsInt, IsOptional, IsString, IsUUID, MaxLength, Min } from 'class-validator';
import { Permission } from '@university-erp/shared';
import { Permissions } from '../common/decorators/permissions.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { CurriculumService } from './curriculum.service';

class AddCourseDto {
  @IsUUID()
  courseId: string;

  @IsInt()
  @Min(1)
  semesterNumber: number;

  @IsOptional()
  @IsBoolean()
  required?: boolean;
}

class UpdateCourseDto {
  @IsOptional()
  @IsInt()
  @Min(1)
  semesterNumber?: number;

  @IsOptional()
  @IsBoolean()
  required?: boolean;
}

class OrderDto {
  @IsArray()
  @ArrayUnique()
  @IsUUID(undefined, { each: true })
  entryIds: string[];
}

class CloneDto {
  @IsString()
  @MaxLength(120)
  name: string;
}

class RelationDto {
  @IsUUID()
  courseId: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  note?: string;
}

@ApiTags('academics/curricula')
@ApiBearerAuth()
@Controller('academics/curricula/:id')
@Permissions(Permission.MANAGE_ACADEMIC)
export class CurriculumController {
  constructor(private readonly curricula: CurriculumService) {}

  @Get()
  detail(@Param('id', ParseUUIDPipe) id: string) {
    return this.curricula.detail(id);
  }

  @Post('courses')
  add(@Param('id', ParseUUIDPipe) id: string, @Body() dto: AddCourseDto, @CurrentUser('id') actorId: string) {
    return this.curricula.addCourse(id, dto.courseId, dto.semesterNumber, dto.required ?? true, actorId);
  }

  @Patch('courses/:entryId')
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('entryId', ParseUUIDPipe) entryId: string,
    @Body() dto: UpdateCourseDto,
    @CurrentUser('id') actorId: string,
  ) {
    return this.curricula.updateCourse(id, entryId, dto, actorId);
  }

  @Delete('courses/:entryId')
  remove(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('entryId', ParseUUIDPipe) entryId: string,
    @CurrentUser('id') actorId: string,
  ) {
    return this.curricula.removeCourse(id, entryId, actorId);
  }

  @Put('semesters/:number/order')
  reorder(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('number', ParseIntPipe) semester: number,
    @Body() dto: OrderDto,
    @CurrentUser('id') actorId: string,
  ) {
    return this.curricula.reorder(id, semester, dto.entryIds, actorId);
  }

  @Post('publish')
  @ApiOperation({ summary: 'Publish a draft after checking prerequisites' })
  publish(@Param('id', ParseUUIDPipe) id: string, @CurrentUser('id') actorId: string) {
    return this.curricula.publish(id, actorId);
  }

  @Post('unpublish')
  @ApiOperation({ summary: 'Return an unused published version to draft' })
  unpublish(@Param('id', ParseUUIDPipe) id: string, @CurrentUser('id') actorId: string) {
    return this.curricula.unpublish(id, actorId);
  }

  @Post('archive')
  archive(@Param('id', ParseUUIDPipe) id: string, @CurrentUser('id') actorId: string) {
    return this.curricula.archive(id, actorId);
  }

  @Post('clone')
  @ApiOperation({ summary: 'Copy into a new draft version' })
  clone(@Param('id', ParseUUIDPipe) id: string, @Body() dto: CloneDto, @CurrentUser('id') actorId: string) {
    return this.curricula.clone(id, dto.name, actorId);
  }
}

@ApiTags('academics/courses')
@ApiBearerAuth()
@Controller('academics/courses/:id')
@Permissions(Permission.MANAGE_ACADEMIC)
export class CourseRelationsController {
  constructor(private readonly curricula: CurriculumService) {}

  @Get()
  detail(@Param('id', ParseUUIDPipe) id: string) {
    return this.curricula.course(id);
  }

  @Post('prerequisites')
  addPrerequisite(@Param('id', ParseUUIDPipe) id: string, @Body() dto: RelationDto, @CurrentUser('id') actorId: string) {
    return this.curricula.addPrerequisite(id, dto.courseId, actorId);
  }

  @Delete('prerequisites/:otherId')
  removePrerequisite(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('otherId', ParseUUIDPipe) otherId: string,
    @CurrentUser('id') actorId: string,
  ) {
    return this.curricula.removePrerequisite(id, otherId, actorId);
  }

  @Post('equivalencies')
  addEquivalent(@Param('id', ParseUUIDPipe) id: string, @Body() dto: RelationDto, @CurrentUser('id') actorId: string) {
    return this.curricula.addEquivalent(id, dto.courseId, dto.note, actorId);
  }

  @Delete('equivalencies/:otherId')
  removeEquivalent(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('otherId', ParseUUIDPipe) otherId: string,
    @CurrentUser('id') actorId: string,
  ) {
    return this.curricula.removeEquivalent(id, otherId, actorId);
  }
}
