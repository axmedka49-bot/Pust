import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post, Put, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Permission } from '@university-erp/shared';
import { AssignmentsService } from './assignments.service';
import { Permissions } from '../common/decorators/permissions.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import {
  BulkRubricDto,
  CreateAssignmentDto,
  CreateRubricCriterionDto,
  GradeSubmissionDto,
  UpdateAssignmentDto,
  UpdateRubricCriterionDto,
} from './dto/assignments.dto';

// These routes cover every course. Lecturers manage their own courses' assignments in their portal.
const OFFICE = [Permission.MANAGE_ASSIGNMENTS, Permission.MANAGE_ACADEMIC];

@ApiTags('assignments')
@ApiBearerAuth()
@Controller('assignments')
export class AssignmentsController {
  constructor(private readonly assignments: AssignmentsService) {}

  @Get('courses')
  @Permissions(...OFFICE)
  @ApiOperation({ summary: 'Course references for assignment creation' })
  courses() {
    return this.assignments.courseRefs();
  }

  @Get('semesters')
  @Permissions(...OFFICE)
  @ApiOperation({ summary: 'Semester references for assignment creation' })
  semesters() {
    return this.assignments.semesterRefs();
  }

  @Get()
  @Permissions(...OFFICE)
  @ApiOperation({ summary: 'List assignments with deadline + submission stats' })
  findAll(
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Query('courseId') courseId?: string,
    @Query('semesterId') semesterId?: string,
    @Query('status') status?: string,
    @Query('search') search?: string,
  ) {
    return this.assignments.findAll({
      page: page ? Number(page) : undefined,
      limit: limit ? Number(limit) : undefined,
      courseId,
      semesterId,
      status,
      search,
    });
  }

  @Get(':id')
  @Permissions(...OFFICE)
  @ApiOperation({ summary: 'Assignment detail with rubric and submission roster' })
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.assignments.getAssignment(id);
  }

  @Post()
  @Permissions(...OFFICE)
  @ApiOperation({ summary: 'Create an assignment' })
  create(@Body() dto: CreateAssignmentDto, @CurrentUser('id') actorId: string) {
    return this.assignments.createAssignment(dto, actorId);
  }

  @Patch(':id')
  @Permissions(...OFFICE)
  @ApiOperation({ summary: 'Update an assignment' })
  update(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateAssignmentDto, @CurrentUser('id') actorId: string) {
    return this.assignments.updateAssignment(id, dto, actorId);
  }

  @Delete(':id')
  @Permissions(...OFFICE)
  @ApiOperation({ summary: 'Delete an assignment' })
  remove(@Param('id', ParseUUIDPipe) id: string, @CurrentUser('id') actorId: string) {
    return this.assignments.deleteAssignment(id, actorId);
  }

  // ---------------------------------------------------------------- Rubrics
  @Get(':id/rubric')
  @Permissions(...OFFICE)
  @ApiOperation({ summary: 'Get assignment rubric' })
  rubric(@Param('id', ParseUUIDPipe) id: string) {
    return this.assignments.getAssignment(id, false);
  }

  @Post(':id/rubric')
  @Permissions(...OFFICE)
  @ApiOperation({ summary: 'Add a rubric criterion' })
  rubricCreate(@Param('id', ParseUUIDPipe) id: string, @Body() dto: CreateRubricCriterionDto, @CurrentUser('id') actorId: string) {
    return this.assignments.createRubric(id, dto, actorId);
  }

  @Put(':id/rubric')
  @Permissions(...OFFICE)
  @ApiOperation({ summary: 'Replace the whole rubric' })
  rubricReplace(@Param('id', ParseUUIDPipe) id: string, @Body() dto: BulkRubricDto, @CurrentUser('id') actorId: string) {
    return this.assignments.replaceRubric(id, dto, actorId);
  }

  @Patch('rubric/:criterionId')
  @Permissions(...OFFICE)
  @ApiOperation({ summary: 'Update a rubric criterion' })
  rubricUpdate(@Param('criterionId', ParseUUIDPipe) criterionId: string, @Body() dto: UpdateRubricCriterionDto, @CurrentUser('id') actorId: string) {
    return this.assignments.updateRubric(criterionId, dto, actorId);
  }

  @Delete('rubric/:criterionId')
  @Permissions(...OFFICE)
  @ApiOperation({ summary: 'Delete a rubric criterion' })
  rubricRemove(@Param('criterionId', ParseUUIDPipe) criterionId: string, @CurrentUser('id') actorId: string) {
    return this.assignments.deleteRubric(criterionId, actorId);
  }

  // ------------------------------------------------------------ Submissions
  @Get(':id/submissions')
  @Permissions(...OFFICE)
  @ApiOperation({ summary: 'Submissions with late status' })
  submissions(@Param('id', ParseUUIDPipe) id: string, @Query('status') status?: string) {
    return this.assignments.submissions(id, { status });
  }

  @Post(':id/submissions/:submissionId/grade')
  @Permissions(...OFFICE)
  @ApiOperation({ summary: 'Grade a submission with feedback + rubric scores' })
  grade(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('submissionId', ParseUUIDPipe) submissionId: string,
    @Body() dto: GradeSubmissionDto,
    @CurrentUser('id') actorId: string,
  ) {
    return this.assignments.gradeSubmission(id, submissionId, dto, actorId);
  }

  @Post(':id/submissions/:submissionId/auto-grade')
  @Permissions(...OFFICE)
  @ApiOperation({ summary: 'Auto-compute grade from rubric scores' })
  autoGrade(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('submissionId', ParseUUIDPipe) submissionId: string,
    @CurrentUser('id') actorId: string,
  ) {
    return this.assignments.autoGradeFromRubric(id, submissionId, actorId);
  }
}
