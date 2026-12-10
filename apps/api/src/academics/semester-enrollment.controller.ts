import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Permission } from '@university-erp/shared';
import { Permissions } from '../common/decorators/permissions.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { SemesterEnrollmentService } from './semester-enrollment.service';

@ApiTags('academics/semester-enrollments')
@ApiBearerAuth()
@Controller('academics/semester-enrollments')
export class SemesterEnrollmentController {
  constructor(private readonly service: SemesterEnrollmentService) {}

  @Get('student/:studentProfileId')
  @Permissions(Permission.MANAGE_ACADEMIC)
  @ApiOperation({ summary: 'List semester enrollment history for a student' })
  byStudent(
    @Param('studentProfileId') studentProfileId: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.service.findByStudent(
      studentProfileId,
      page ? Number(page) : undefined,
      limit ? Number(limit) : undefined,
    );
  }

  @Get('semester/:semesterId')
  @Permissions(Permission.MANAGE_ACADEMIC)
  @ApiOperation({ summary: 'List students enrolled in a semester' })
  bySemester(
    @Param('semesterId') semesterId: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.service.findBySemester(
      semesterId,
      page ? Number(page) : undefined,
      limit ? Number(limit) : undefined,
    );
  }

  @Post('enroll')
  @Permissions(Permission.MANAGE_ACADEMIC)
  @ApiOperation({ summary: 'Enroll a student in a semester' })
  enroll(
    @Body() body: { studentProfileId: string; semesterId: string },
    @CurrentUser('id') actorId?: string,
  ) {
    return this.service.enroll(body.studentProfileId, body.semesterId, actorId);
  }

  @Post('withdraw')
  @Permissions(Permission.MANAGE_ACADEMIC)
  @ApiOperation({ summary: 'Withdraw a student from a semester' })
  withdraw(
    @Body() body: { studentProfileId: string; semesterId: string },
    @CurrentUser('id') actorId?: string,
  ) {
    return this.service.withdraw(body.studentProfileId, body.semesterId, actorId);
  }

  @Post('complete')
  @Permissions(Permission.MANAGE_ACADEMIC)
  @ApiOperation({ summary: 'Mark a student semester as completed with optional GPA' })
  complete(
    @Body() body: { studentProfileId: string; semesterId: string; termGpa?: number },
    @CurrentUser('id') actorId?: string,
  ) {
    return this.service.complete(body.studentProfileId, body.semesterId, body.termGpa, actorId);
  }

  @Get('promote/preview')
  @Permissions(Permission.MANAGE_ACADEMIC)
  @ApiOperation({ summary: 'Preview students eligible for semester promotion (paginated)' })
  previewPromotionStudents(
    @Query('programId') programId?: string,
    @Query('departmentId') departmentId?: string,
    @Query('facultyId') facultyId?: string,
    @Query('fromSemesterId') fromSemesterId?: string,
    @Query('batchId') batchId?: string,
    @Query('shiftId') shiftId?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.service.previewPromotionStudents({
      programId: programId || undefined,
      departmentId: departmentId || undefined,
      facultyId: facultyId || undefined,
      fromSemesterId: fromSemesterId || undefined,
      batchId: batchId || undefined,
      shiftId: shiftId || undefined,
      page: page ? Number(page) : undefined,
      limit: limit ? Number(limit) : undefined,
    });
  }

  @Post('promote')
  @Permissions(Permission.MANAGE_ACADEMIC)
  @ApiOperation({ summary: 'Bulk promote students from one semester to the next' })
  promote(
    @Body() body: {
      fromSemesterId: string;
      toSemesterId: string;
      programId?: string;
      departmentId?: string;
      facultyId?: string;
      incrementYear?: boolean;
      batchId?: string;
      shiftId?: string;
    },
    @CurrentUser('id') actorId?: string,
  ) {
    return this.service.promote(
      body.fromSemesterId,
      body.toSemesterId,
      {
        programId: body.programId,
        departmentId: body.departmentId,
        facultyId: body.facultyId,
        incrementYear: body.incrementYear,
        batchId: body.batchId,
        shiftId: body.shiftId,
      },
      actorId,
    );
  }
}
