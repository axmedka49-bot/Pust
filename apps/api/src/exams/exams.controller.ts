import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Permission } from '@university-erp/shared';
import { ExamsService } from './exams.service';
import { Permissions } from '../common/decorators/permissions.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import {
  ApproveGradesDto,
  ComputeGradesDto,
  CreateExamDto,
  EnterMarksDto,
  PublishResultsDto,
  UpdateExamDto,
} from './dto/exams.dto';

@ApiTags('exams')
@ApiBearerAuth()
@Controller('exams')
export class ExamsController {
  constructor(private readonly exams: ExamsService) {}

  @Get()
  @Permissions(Permission.MANAGE_EXAMS)
  @ApiOperation({ summary: 'List exams' })
  findAll(
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Query('courseId') courseId?: string,
    @Query('semesterId') semesterId?: string,
    @Query('type') type?: string,
    @Query('status') status?: string,
    @Query('search') search?: string,
  ) {
    return this.exams.findExams({
      page: page ? Number(page) : undefined,
      limit: limit ? Number(limit) : undefined,
      courseId,
      semesterId,
      type,
      status,
      search,
    });
  }

  @Get('grade-scale')
  @Permissions(Permission.MANAGE_EXAMS)
  @ApiOperation({ summary: 'Get grade scale' })
  gradeScale() {
    return {
      scale: [
        { min: 85, grade: 'A', points: 4.0 },
        { min: 80, grade: 'A-', points: 3.7 },
        { min: 75, grade: 'B+', points: 3.3 },
        { min: 70, grade: 'B', points: 3.0 },
        { min: 65, grade: 'B-', points: 2.7 },
        { min: 60, grade: 'C+', points: 2.3 },
        { min: 55, grade: 'C', points: 2.0 },
        { min: 50, grade: 'C-', points: 1.7 },
        { min: 45, grade: 'D', points: 1.0 },
        { min: 0, grade: 'F', points: 0.0 },
      ],
    };
  }

  @Get('grades')
  @Permissions(Permission.MANAGE_RESULTS)
  @ApiOperation({ summary: 'Assessment grade rows (draft -> published)' })
  grades(
    @Query('courseId') courseId?: string,
    @Query('semesterId') semesterId?: string,
    @Query('status') status?: string,
  ) {
    return this.exams.gradesDraft({ courseId, semesterId, status });
  }

  @Post('grades/compute')
  @Permissions(Permission.MANAGE_RESULTS)
  @ApiOperation({ summary: 'Compute assessment grades from completed exam marks' })
  compute(@Body() dto: ComputeGradesDto, @CurrentUser('id') actorId: string) {
    return this.exams.computeGrades(dto, actorId);
  }

  @Post('grades/approve')
  @Permissions(Permission.MANAGE_RESULTS)
  @ApiOperation({ summary: 'Approve computed grades' })
  approve(@Body() dto: ApproveGradesDto, @CurrentUser('id') actorId: string) {
    return this.exams.approveGrades(dto, actorId);
  }

  @Post('grades/submit')
  @Permissions(Permission.MANAGE_RESULTS)
  @ApiOperation({ summary: 'Submit draft grades for approval' })
  submit(@Body() dto: ApproveGradesDto, @CurrentUser('id') actorId: string) {
    return this.exams.submitForApproval(dto, actorId);
  }

  @Post('grades/publish')
  @Permissions(Permission.MANAGE_RESULTS)
  @ApiOperation({ summary: 'Publish approved grades to results' })
  publish(@Body() dto: PublishResultsDto, @CurrentUser('id') actorId: string) {
    return this.exams.publishResults(dto, actorId);
  }

  @Get('students/:studentProfileId/results')
  @Permissions(Permission.VIEW_RESULTS)
  @ApiOperation({ summary: 'Public results for a student' })
  studentResults(@Param('studentProfileId') studentProfileId: string) {
    return this.exams.studentResults(studentProfileId);
  }

  @Get('students/:studentProfileId/gpa')
  @Permissions(Permission.VIEW_RESULTS)
  @ApiOperation({ summary: 'GPA for a student (optionally per semester)' })
  studentGpa(
    @Param('studentProfileId') studentProfileId: string,
    @Query('semesterId') semesterId?: string,
  ) {
    return this.exams.computeGpa(studentProfileId, semesterId);
  }

  @Get('students/:studentProfileId/snapshot')
  @Permissions(Permission.VIEW_RESULTS)
  @ApiOperation({ summary: 'Full academic snapshot: CGPA, standing, semesters' })
  studentSnapshot(@Param('studentProfileId') studentProfileId: string) {
    return this.exams.computeAssessmentSnapshot(studentProfileId);
  }

  @Get('students/:studentProfileId/graduation')
  @Permissions(Permission.MANAGE_RESULTS)
  @ApiOperation({ summary: 'Graduation eligibility check' })
  studentGraduation(@Param('studentProfileId') studentProfileId: string) {
    return this.exams.graduationEligibility(studentProfileId);
  }

  @Get('final-review/faculties')
  @Permissions(Permission.MANAGE_RESULTS)
  @ApiOperation({ summary: 'Faculties for final exam review' })
  finalReviewFaculties() {
    return this.exams.reviewFaculties();
  }

  @Get('final-review/programs')
  @Permissions(Permission.MANAGE_RESULTS)
  @ApiOperation({ summary: 'Programs within a faculty for final exam review' })
  finalReviewPrograms(@Query('facultyId') facultyId: string) {
    return this.exams.reviewPrograms(facultyId);
  }

  @Get('final-review/courses')
  @Permissions(Permission.MANAGE_RESULTS)
  @ApiOperation({ summary: 'Courses of a program for final exam review' })
  finalReviewCourses(@Query('programId') programId: string) {
    return this.exams.reviewCourses(programId);
  }

  @Get('final-review/course/:courseId')
  @Permissions(Permission.MANAGE_RESULTS)
  @ApiOperation({ summary: 'Final exams and roster for a course (review)' })
  finalReviewCourse(
    @Param('courseId', ParseUUIDPipe) courseId: string,
    @Query('programId') programId?: string,
  ) {
    return this.exams.reviewCourse(courseId, programId);
  }

  @Post('final-review/:examId/release')
  @Permissions(Permission.MANAGE_RESULTS)
  @ApiOperation({ summary: 'Release a final exam so students can see the results' })
  releaseFinal(@Param('examId', ParseUUIDPipe) examId: string, @CurrentUser('id') actorId: string) {
    return this.exams.releaseFinalExam(examId, actorId);
  }

  @Get(':id')
  @Permissions(Permission.MANAGE_EXAMS)
  @ApiOperation({ summary: 'Get an exam' })
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.exams.getExam(id);
  }

  @Get(':id/roster')
  @Permissions(Permission.MANAGE_EXAMS)
  @ApiOperation({ summary: 'Exam roster with existing marks' })
  roster(@Param('id', ParseUUIDPipe) id: string) {
    return this.exams.examRoster(id);
  }

  @Post(':id/marks')
  @Permissions(Permission.MANAGE_EXAMS)
  @ApiOperation({ summary: 'Enter marks for an exam roster' })
  enterMarks(@Param('id', ParseUUIDPipe) id: string, @Body() dto: EnterMarksDto, @CurrentUser('id') actorId: string) {
    return this.exams.enterMarks(id, dto, actorId);
  }

  @Patch(':id/status')
  @Permissions(Permission.MANAGE_EXAMS)
  @ApiOperation({ summary: 'Transition exam lifecycle status' })
  setStatus(@Param('id', ParseUUIDPipe) id: string, @Body('status') status: string, @CurrentUser('id') actorId: string) {
    return this.exams.setExamStatus(id, status as never, actorId);
  }

  @Post()
  @Permissions(Permission.MANAGE_EXAMS)
  @ApiOperation({ summary: 'Create an exam' })
  create(@Body() dto: CreateExamDto, @CurrentUser('id') actorId: string) {
    return this.exams.createExam(dto, actorId);
  }

  @Patch(':id')
  @Permissions(Permission.MANAGE_EXAMS)
  @ApiOperation({ summary: 'Update an exam' })
  update(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateExamDto, @CurrentUser('id') actorId: string) {
    return this.exams.updateExam(id, dto, actorId);
  }

  @Delete(':id')
  @Permissions(Permission.MANAGE_EXAMS)
  @ApiOperation({ summary: 'Delete an exam' })
  remove(@Param('id', ParseUUIDPipe) id: string, @CurrentUser('id') actorId: string) {
    return this.exams.deleteExam(id, actorId);
  }
}