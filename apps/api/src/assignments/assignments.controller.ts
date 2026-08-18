import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post, Put, Query, UploadedFile, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiConsumes, ApiOperation, ApiTags } from '@nestjs/swagger';
import { diskStorage } from 'multer';
import { join } from 'path';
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

const slug = (name: string) => name.replace(/[^a-zA-Z0-9._-]/g, '_').slice(-60);

@ApiTags('assignments')
@ApiBearerAuth()
@Controller('assignments')
export class AssignmentsController {
  constructor(private readonly assignments: AssignmentsService) {}

  @Get('courses')
  @Permissions(Permission.MANAGE_ASSIGNMENTS)
  @ApiOperation({ summary: 'Course references for assignment creation' })
  courses() {
    return this.assignments.courseRefs();
  }

  @Get('semesters')
  @Permissions(Permission.MANAGE_ASSIGNMENTS)
  @ApiOperation({ summary: 'Semester references for assignment creation' })
  semesters() {
    return this.assignments.semesterRefs();
  }

  @Get()
  @Permissions(Permission.MANAGE_ASSIGNMENTS)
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
  @Permissions(Permission.MANAGE_ASSIGNMENTS)
  @ApiOperation({ summary: 'Assignment detail with rubric and submission roster' })
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.assignments.getAssignment(id);
  }

  @Post()
  @Permissions(Permission.MANAGE_ASSIGNMENTS)
  @ApiOperation({ summary: 'Create an assignment' })
  create(@Body() dto: CreateAssignmentDto, @CurrentUser('id') actorId: string) {
    return this.assignments.createAssignment(dto, actorId);
  }

  @Patch(':id')
  @Permissions(Permission.MANAGE_ASSIGNMENTS)
  @ApiOperation({ summary: 'Update an assignment' })
  update(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateAssignmentDto, @CurrentUser('id') actorId: string) {
    return this.assignments.updateAssignment(id, dto, actorId);
  }

  @Delete(':id')
  @Permissions(Permission.MANAGE_ASSIGNMENTS)
  @ApiOperation({ summary: 'Delete an assignment' })
  remove(@Param('id', ParseUUIDPipe) id: string, @CurrentUser('id') actorId: string) {
    return this.assignments.deleteAssignment(id, actorId);
  }

  // ---------------------------------------------------------------- Rubrics
  @Get(':id/rubric')
  @Permissions(Permission.MANAGE_ASSIGNMENTS)
  @ApiOperation({ summary: 'Get assignment rubric' })
  rubric(@Param('id', ParseUUIDPipe) id: string) {
    return this.assignments.getAssignment(id, false);
  }

  @Post(':id/rubric')
  @Permissions(Permission.MANAGE_ASSIGNMENTS)
  @ApiOperation({ summary: 'Add a rubric criterion' })
  rubricCreate(@Param('id', ParseUUIDPipe) id: string, @Body() dto: CreateRubricCriterionDto, @CurrentUser('id') actorId: string) {
    return this.assignments.createRubric(id, dto, actorId);
  }

  @Put(':id/rubric')
  @Permissions(Permission.MANAGE_ASSIGNMENTS)
  @ApiOperation({ summary: 'Replace the whole rubric' })
  rubricReplace(@Param('id', ParseUUIDPipe) id: string, @Body() dto: BulkRubricDto, @CurrentUser('id') actorId: string) {
    return this.assignments.replaceRubric(id, dto, actorId);
  }

  @Patch('rubric/:criterionId')
  @Permissions(Permission.MANAGE_ASSIGNMENTS)
  @ApiOperation({ summary: 'Update a rubric criterion' })
  rubricUpdate(@Param('criterionId', ParseUUIDPipe) criterionId: string, @Body() dto: UpdateRubricCriterionDto, @CurrentUser('id') actorId: string) {
    return this.assignments.updateRubric(criterionId, dto, actorId);
  }

  @Delete('rubric/:criterionId')
  @Permissions(Permission.MANAGE_ASSIGNMENTS)
  @ApiOperation({ summary: 'Delete a rubric criterion' })
  rubricRemove(@Param('criterionId', ParseUUIDPipe) criterionId: string, @CurrentUser('id') actorId: string) {
    return this.assignments.deleteRubric(criterionId, actorId);
  }

  // ------------------------------------------------------------ Submissions
  @Get(':id/submissions')
  @Permissions(Permission.MANAGE_ASSIGNMENTS)
  @ApiOperation({ summary: 'Submissions with late status' })
  submissions(@Param('id', ParseUUIDPipe) id: string, @Query('status') status?: string) {
    return this.assignments.submissions(id, { status });
  }

  @Post(':id/submissions/:submissionId/grade')
  @Permissions(Permission.MANAGE_ASSIGNMENTS)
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
  @Permissions(Permission.MANAGE_ASSIGNMENTS)
  @ApiOperation({ summary: 'Auto-compute grade from rubric scores' })
  autoGrade(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('submissionId', ParseUUIDPipe) submissionId: string,
    @CurrentUser('id') actorId: string,
  ) {
    return this.assignments.autoGradeFromRubric(id, submissionId, actorId);
  }

  @Post('submit')
  @Permissions(Permission.VIEW_STUDENT_RECORDS)
  @UseInterceptors(
    FileInterceptor('file', {
      storage: diskStorage({
        destination: join(process.cwd(), 'uploads'),
        filename: (_req, file, cb) => {
          const ext = file.originalname.includes('.') ? (file.originalname.split('.').pop() ?? '') : '';
          const base = slug(file.originalname.replace(/\.[^.]+$/, '')) || 'file';
          cb(null, `${Date.now()}-${Math.random().toString(36).slice(2, 8)}-${base}${ext ? `.${ext}` : ''}`);
        },
      }),
      limits: { fileSize: 20 * 1024 * 1024 },
    }),
  )
  @ApiConsumes('multipart/form-data')
  @ApiOperation({ summary: 'Student submits an assignment (text + optional file)' })
  submit(
    @Body('content') content: string,
    @Body('assignmentId') assignmentId: string,
    @UploadedFile() file?: MulterFile,
    @CurrentUser('id') actorId?: string,
  ) {
    return this.assignments.submitForStudent(actorId ?? '', assignmentId, { content }, file);
  }
}

interface MulterFile {
  originalname: string;
  mimetype: string;
  size: number;
  filename: string;
}