import { BadRequestException, Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Permission } from '@university-erp/shared';
import { LecturerPortalService } from './lecturer-portal.service';
import { Permissions } from '../common/decorators/permissions.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { CreateAssignmentDto, UpdateAssignmentDto } from '../assignments/dto/assignments.dto';
import {
  GradeSubmissionPortalDto,
  SaveAttendanceDto,
  SaveItemScoresDto,
  SaveMarksPortalDto,
  SendMessageDto,
} from './dto/lecturer-portal.dto';

@ApiTags('lecturers')
@ApiBearerAuth()
@Controller('lecturers/me')
export class LecturerPortalController {
  constructor(private readonly portal: LecturerPortalService) {}

  @Get('overview')
  @Permissions(Permission.VIEW_ATTENDANCE)
  @ApiOperation({ summary: 'Lecturer dashboard overview' })
  overview(@CurrentUser('id') userId: string) {
    return this.portal.overview(userId);
  }

  @Get('courses')
  @Permissions(Permission.VIEW_ATTENDANCE)
  @ApiOperation({ summary: 'Courses assigned to the authenticated lecturer' })
  myCourses(@CurrentUser('id') userId: string) {
    return this.portal.myCourses(userId);
  }

  @Get('timetable')
  @Permissions(Permission.VIEW_ATTENDANCE)
  @ApiOperation({ summary: 'Weekly timetable for the authenticated lecturer' })
  timetable(@CurrentUser('id') userId: string) {
    return this.portal.timetable(userId);
  }

  @Get('courses/attendance/:courseId')
  @Permissions(Permission.MANAGE_ATTENDANCE)
  @ApiOperation({ summary: 'Attendance roster for a course and date' })
  attendance(
    @Param('courseId', ParseUUIDPipe) courseId: string,
    @Query('date') date?: string,
    @CurrentUser('id') userId?: string,
  ) {
    return this.portal.attendance(courseId, userId ?? '', date);
  }

  @Post('courses/attendance/:courseId')
  @Permissions(Permission.MANAGE_ATTENDANCE)
  @ApiOperation({ summary: 'Save attendance for a course and date' })
  saveAttendance(
    @Param('courseId', ParseUUIDPipe) courseId: string,
    @Body() dto: SaveAttendanceDto,
    @CurrentUser('id') userId?: string,
  ) {
    return this.portal.saveAttendance(courseId, userId ?? '', dto);
  }

  @Get('assignments')
  @Permissions(Permission.MANAGE_ASSIGNMENTS)
  @ApiOperation({ summary: 'Assignments for the lecturer\'s courses' })
  assignments(
    @CurrentUser('id') userId: string,
    @Query('courseId') courseId?: string,
    @Query('semesterId') semesterId?: string,
    @Query('class') classFilter?: string,
  ) {
    return this.portal.assignments(userId, { courseId, semesterId, class: classFilter });
  }

  @Get('assignments/semesters')
  @Permissions(Permission.MANAGE_ASSIGNMENTS)
  @ApiOperation({ summary: 'Semester references for the lecturer' })
  semesterRefs(@CurrentUser('id') userId: string) {
    return this.portal.semesterRefs(userId);
  }

  @Get('assignments/classes')
  @Permissions(Permission.MANAGE_ASSIGNMENTS)
  @ApiOperation({ summary: 'Class references across the lecturer\'s courses' })
  classRefs(@CurrentUser('id') userId: string) {
    return this.portal.classRefs(userId);
  }

  @Get('assignments/roster')
  @Permissions(Permission.MANAGE_ASSIGNMENTS)
  @ApiOperation({ summary: 'Students an assignment would be assigned to (course + semester + class)' })
  roster(
    @Query('courseId') courseId: string,
    @Query('semesterId') semesterId?: string,
    @Query('class') classFilter?: string,
    @CurrentUser('id') userId: string = '',
  ) {
    return this.portal.assignmentCandidates(userId, courseId, semesterId, classFilter);
  }

  @Post('assignments')
  @Permissions(Permission.MANAGE_ASSIGNMENTS)
  @ApiOperation({ summary: 'Create an assignment for one of the lecturer\'s courses' })
  createAssignment(@Body() dto: CreateAssignmentDto, @CurrentUser('id') userId: string) {
    return this.portal.createAssignment(userId, dto);
  }

  @Patch('assignments/:id')
  @Permissions(Permission.MANAGE_ASSIGNMENTS)
  @ApiOperation({ summary: 'Update an assignment owned by the lecturer' })
  updateAssignment(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateAssignmentDto,
    @CurrentUser('id') userId: string,
  ) {
    return this.portal.updateAssignment(userId, id, dto);
  }

  @Delete('assignments/:id')
  @Permissions(Permission.MANAGE_ASSIGNMENTS)
  @ApiOperation({ summary: 'Delete an assignment owned by the lecturer' })
  deleteAssignment(@Param('id', ParseUUIDPipe) id: string, @CurrentUser('id') userId: string) {
    return this.portal.deleteAssignment(userId, id);
  }

  @Get('assignments/:id/submissions')
  @Permissions(Permission.MANAGE_ASSIGNMENTS)
  @ApiOperation({ summary: 'Submissions for an assignment' })
  submissions(@Param('id', ParseUUIDPipe) id: string, @CurrentUser('id') userId: string) {
    return this.portal.assignmentSubmissions(id, userId);
  }

  @Post('assignments/:id/submissions/:submissionId/grade')
  @Permissions(Permission.MANAGE_ASSIGNMENTS)
  @ApiOperation({ summary: 'Grade a student submission' })
  gradeSubmission(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('submissionId', ParseUUIDPipe) submissionId: string,
    @Body() dto: GradeSubmissionPortalDto,
    @CurrentUser('id') userId?: string,
  ) {
    return this.portal.gradeSubmission(id, submissionId, dto, userId ?? '');
  }

  @Post('assignments/:id/submissions/:submissionId/reopen')
  @Permissions(Permission.MANAGE_ASSIGNMENTS)
  @ApiOperation({ summary: 'Re-open a student submission so they can submit again' })
  reopenSubmission(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('submissionId', ParseUUIDPipe) submissionId: string,
    @CurrentUser('id') userId: string,
  ) {
    return this.portal.reopenSubmission(id, submissionId, userId);
  }

  @Get('grade-entry/courses')
  @Permissions(Permission.MANAGE_RESULTS)
  @ApiOperation({ summary: 'Courses available for grade entry' })
  gradeEntryCourses(@CurrentUser('id') userId: string) {
    return this.portal.gradeEntryCourses(userId);
  }

  @Get('grade-entry/templates')
  @Permissions(Permission.MANAGE_RESULTS)
  @ApiOperation({ summary: 'Standard exam templates for grade entry' })
  gradeEntryTemplates() {
    return this.portal.gradeEntryTemplates();
  }

  @Get('grade-entry/programs')
  @Permissions(Permission.MANAGE_RESULTS)
  @ApiOperation({ summary: 'Programs featuring courses the lecturer teaches' })
  gradeEntryPrograms(@CurrentUser('id') userId: string) {
    return this.portal.gradeEntryPrograms(userId);
  }

  @Get('grade-entry/programs/:programId/courses')
  @Permissions(Permission.MANAGE_RESULTS)
  @ApiOperation({ summary: 'Courses of a program taught by the lecturer' })
  gradeEntryProgramCourses(@Param('programId', ParseUUIDPipe) programId: string, @CurrentUser('id') userId: string) {
    return this.portal.gradeEntryProgramCourses(programId, userId);
  }

  @Get('grade-entry/session')
  @Permissions(Permission.MANAGE_RESULTS)
  @ApiOperation({ summary: 'Find or create an exam session for a template+program+course and return its roster' })
  gradeEntrySession(
    @Query('templateId') templateId: string,
    @Query('programId') programId: string,
    @Query('courseId') courseId: string,
    @CurrentUser('id') userId: string,
  ) {
    if (!templateId || !programId || !courseId) {
      throw new BadRequestException('templateId, programId and courseId are required');
    }
    return this.portal.findOrCreateExamForProgram({ templateId, programId, courseId }, userId);
  }

  @Get('grade-entry/courses/:courseId/exams')
  @Permissions(Permission.MANAGE_RESULTS)
  @ApiOperation({ summary: 'Exams for a grade-entry course' })
  examsForCourse(@Param('courseId', ParseUUIDPipe) courseId: string, @CurrentUser('id') userId: string) {
    return this.portal.examsForCourse(courseId, userId);
  }

  @Get('grade-entry/exams/:examId/roster')
  @Permissions(Permission.MANAGE_RESULTS)
  @ApiOperation({ summary: 'Roster with existing marks for an exam' })
  examRoster(@Param('examId', ParseUUIDPipe) examId: string, @CurrentUser('id') userId: string) {
    return this.portal.examRoster(examId, userId);
  }

  @Post('grade-entry/exams/:examId/marks')
  @Permissions(Permission.MANAGE_RESULTS)
  @ApiOperation({ summary: 'Enter marks for an exam' })
  saveMarks(
    @Param('examId', ParseUUIDPipe) examId: string,
    @Body() dto: SaveMarksPortalDto,
    @CurrentUser('id') userId?: string,
  ) {
    return this.portal.saveMarks(examId, dto, userId ?? '');
  }

  @Post('grade-entry/exams/:examId/items')
  @Permissions(Permission.MANAGE_RESULTS)
  @ApiOperation({ summary: 'Enter points for the assessment items' })
  saveItems(
    @Param('examId', ParseUUIDPipe) examId: string,
    @Body() dto: SaveItemScoresDto,
    @CurrentUser('id') userId: string,
  ) {
    return this.portal.saveItemScores(examId, dto.scores, userId);
  }

  @Get('courses/:courseId/progress')
  @Permissions(Permission.MANAGE_RESULTS)
  @ApiOperation({ summary: 'Per-student progress for a course' })
  progress(@Param('courseId', ParseUUIDPipe) courseId: string, @CurrentUser('id') userId: string) {
    return this.portal.progress(courseId, userId);
  }

  @Get('messages')
  @Permissions(Permission.MANAGE_RESULTS)
  @ApiOperation({ summary: 'Message conversations for the lecturer' })
  messages(@CurrentUser('id') userId: string) {
    return this.portal.messages(userId);
  }

  @Get('messages/recipients')
  @Permissions(Permission.MANAGE_RESULTS)
  @ApiOperation({ summary: 'Students available as message recipients' })
  recipients(@CurrentUser('id') userId: string) {
    return this.portal.dashboardRecipients(userId);
  }

  @Get('messages/:studentProfileId')
  @Permissions(Permission.MANAGE_RESULTS)
  @ApiOperation({ summary: 'Message thread with a student' })
  thread(@Param('studentProfileId', ParseUUIDPipe) studentProfileId: string, @CurrentUser('id') userId: string) {
    return this.portal.thread(studentProfileId, userId);
  }

  @Post('messages')
  @Permissions(Permission.MANAGE_RESULTS)
  @ApiOperation({ summary: 'Send a message to a student' })
  sendMessage(@Body() dto: SendMessageDto, @CurrentUser('id') userId?: string) {
    return this.portal.sendMessage(dto, userId ?? '');
  }
}