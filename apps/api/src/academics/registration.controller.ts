import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Permission } from '@university-erp/shared';
import { AcademicOperationsService } from './academic-operations.service';
import { Permissions } from '../common/decorators/permissions.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';

@ApiTags('academics')
@ApiBearerAuth()
@Controller('academics/registrations')
export class RegistrationController {
  constructor(private readonly ops: AcademicOperationsService) {}

  @Get()
  @Permissions(Permission.MANAGE_ACADEMIC)
  @ApiOperation({ summary: 'List course registrations' })
  list(
    @Query('semesterId') semesterId?: string,
    @Query('status') status?: string,
    @Query('courseId') courseId?: string,
    @Query('programId') programId?: string,
  ) {
    return this.ops.listRegistrations({ semesterId, status, courseId, programId });
  }

  @Post()
  @Permissions(Permission.MANAGE_ACADEMIC)
  @ApiOperation({ summary: 'Register / re-register a student to a course' })
  enroll(
    @Body() body: { studentProfileId: string; courseId: string; semesterId?: string },
    @CurrentUser('id') actorId?: string,
  ) {
    return this.ops.enroll(body.studentProfileId, body.courseId, body.semesterId, actorId);
  }

  @Post('bulk')
  @Permissions(Permission.MANAGE_ACADEMIC)
  @ApiOperation({ summary: 'Enroll all active students of a program into one or more courses' })
  enrollBulk(
    @Body() body: { programId: string; courseIds: string[]; semesterId?: string },
    @CurrentUser('id') actorId?: string,
  ) {
    return this.ops.enrollBulk(body.programId, body.courseIds ?? [], body.semesterId, actorId);
  }

  @Post(':id/drop')
  @Permissions(Permission.MANAGE_ACADEMIC)
  @ApiOperation({ summary: 'Drop a course registration' })
  drop(@Param('id') id: string, @CurrentUser('id') actorId?: string) {
    return this.ops.drop(id, actorId);
  }
}