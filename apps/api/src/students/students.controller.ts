import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Permission } from '@university-erp/shared';
import { StudentsService } from './students.service';
import { Permissions } from '../common/decorators/permissions.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import {
  AddDocumentDto,
  AddGuardianDto,
  AlumniDto,
  CreateStudentDto,
  CreateSuspendDto,
  CreateTransferDto,
  GraduateDto,
  UpdateStudentDto,
  UpdateTransferDto,
  UpsertMedicalDto,
} from './dto/student.dto';
import { AccessControlService } from '../authorization/access-control.service';

@ApiTags('students')
@ApiBearerAuth()
@Controller('students')
export class StudentsController {
  constructor(
    private readonly studentsService: StudentsService,
    private readonly access: AccessControlService,
  ) {}

  @Get()
  @Permissions(Permission.VIEW_STUDENT_RECORDS)
  @ApiOperation({ summary: 'List student profiles (paginated, searchable)' })
  async findAll(
    @CurrentUser('id') userId: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Query('search') search?: string,
    @Query('status') status?: string,
    @Query('intakeYear') intakeYear?: string,
    @Query('facultyId') facultyId?: string,
    @Query('departmentId') departmentId?: string,
    @Query('courseId') courseId?: string,
    @Query('programId') programId?: string,
  ) {
    return this.studentsService.findAll({
      page: page ? Number(page) : undefined,
      limit: limit ? Number(limit) : undefined,
      search,
      status: status as undefined,
      intakeYear,
      facultyId,
      departmentId,
      courseId,
      programId,
      scope: await this.access.studentScope(userId),
    });
  }

  @Get('alumni')
  @Permissions(Permission.VIEW_STUDENT_RECORDS)
  @ApiOperation({ summary: 'List alumni records' })
  async listAlumni(@CurrentUser('id') userId: string, @Query('page') page?: string, @Query('limit') limit?: string) {
    return this.studentsService.listAlumni({
      scope: await this.access.studentScope(userId),
      page: page ? Number(page) : undefined,
      limit: limit ? Number(limit) : undefined,
    });
  }

  @Post()
  @Permissions(Permission.MANAGE_STUDENT_RECORDS)
  @ApiOperation({ summary: 'Create a student profile from a user account' })
  create(@Body() dto: CreateStudentDto, @CurrentUser('id') actorId: string) {
    return this.studentsService.create(dto, actorId);
  }

  @Get(':id')
  @Permissions(Permission.VIEW_STUDENT_RECORDS)
  @ApiOperation({ summary: 'Get a full student profile' })
  async findOne(@Param('id', ParseUUIDPipe) id: string, @CurrentUser('id') userId: string) {
    await this.access.assertStudent(userId, id);
    return this.studentsService.findById(id);
  }

  @Patch(':id')
  @Permissions(Permission.MANAGE_STUDENT_RECORDS)
  @ApiOperation({ summary: 'Update a student profile' })
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateStudentDto,
    @CurrentUser('id') actorId: string,
  ) {
    return this.studentsService.update(id, dto, actorId);
  }

  // ---- Guardians ----
  @Post(':id/guardians')
  @Permissions(Permission.MANAGE_STUDENT_RECORDS)
  @ApiOperation({ summary: 'Add a guardian' })
  addGuardian(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AddGuardianDto,
    @CurrentUser('id') actorId: string,
  ) {
    return this.studentsService.addGuardian(id, dto, actorId);
  }

  @Delete(':id/guardians/:guardianId')
  @Permissions(Permission.MANAGE_STUDENT_RECORDS)
  @ApiOperation({ summary: 'Remove a guardian' })
  removeGuardian(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('guardianId', ParseUUIDPipe) guardianId: string,
    @CurrentUser('id') actorId: string,
  ) {
    return this.studentsService.removeGuardian(id, guardianId, actorId);
  }

  // ---- Documents ----
  @Post(':id/documents')
  @Permissions(Permission.MANAGE_STUDENT_RECORDS)
  @ApiOperation({ summary: 'Attach a document metadata record' })
  addDocument(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AddDocumentDto,
    @CurrentUser('id') actorId: string,
  ) {
    return this.studentsService.addDocument(id, dto, actorId);
  }

  @Patch(':id/documents/:documentId/verify')
  @Permissions(Permission.MANAGE_STUDENT_RECORDS)
  @ApiOperation({ summary: 'Mark a document as verified' })
  verifyDocument(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('documentId', ParseUUIDPipe) documentId: string,
    @Body() body: { verified?: boolean },
    @CurrentUser('id') actorId: string,
  ) {
    return this.studentsService.verifyDocument(id, documentId, body.verified ?? true, actorId);
  }

  @Delete(':id/documents/:documentId')
  @Permissions(Permission.MANAGE_STUDENT_RECORDS)
  @ApiOperation({ summary: 'Remove a document record' })
  removeDocument(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('documentId', ParseUUIDPipe) documentId: string,
    @CurrentUser('id') actorId: string,
  ) {
    return this.studentsService.removeDocument(id, documentId, actorId);
  }

  // ---- Medical ----
  @Put(':id/medical')
  @Permissions(Permission.MANAGE_STUDENT_RECORDS)
  @ApiOperation({ summary: 'Create or update the medical record' })
  upsertMedical(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpsertMedicalDto,
    @CurrentUser('id') actorId: string,
  ) {
    return this.studentsService.upsertMedical(id, dto, actorId);
  }

  // ---- Transfer ----
  @Post(':id/transfers')
  @Permissions(Permission.MANAGE_STUDENT_RECORDS)
  @ApiOperation({ summary: 'Request a transfer' })
  createTransfer(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CreateTransferDto,
    @CurrentUser('id') actorId: string,
  ) {
    return this.studentsService.createTransfer(id, dto, actorId);
  }

  @Patch(':id/transfers/:transferId')
  @Permissions(Permission.MANAGE_STUDENT_RECORDS)
  @ApiOperation({ summary: 'Approve / reject / complete a transfer' })
  updateTransfer(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('transferId', ParseUUIDPipe) transferId: string,
    @Body() dto: UpdateTransferDto,
    @CurrentUser('id') actorId: string,
  ) {
    return this.studentsService.updateTransfer(id, transferId, dto, actorId);
  }

  // ---- Suspension ----
  @Post(':id/suspend')
  @Permissions(Permission.MANAGE_STUDENT_RECORDS)
  @ApiOperation({ summary: 'Suspend a student' })
  suspend(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CreateSuspendDto,
    @CurrentUser('id') actorId: string,
  ) {
    return this.studentsService.suspend(id, dto, actorId);
  }

  @Post(':id/suspensions/:suspensionId/revoke')
  @Permissions(Permission.MANAGE_STUDENT_RECORDS)
  @ApiOperation({ summary: 'Revoke an active suspension' })
  revokeSuspension(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('suspensionId', ParseUUIDPipe) suspensionId: string,
    @CurrentUser('id') actorId: string,
  ) {
    return this.studentsService.revokeSuspension(id, suspensionId, actorId);
  }

  // ---- Graduation / Alumni ----
  @Post(':id/graduate')
  @Permissions(Permission.MANAGE_STUDENT_RECORDS)
  @ApiOperation({ summary: 'Graduate a student (creates graduation record)' })
  graduate(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: GraduateDto,
    @CurrentUser('id') actorId: string,
  ) {
    return this.studentsService.graduate(id, dto, actorId);
  }

  @Put(':id/alumni')
  @Permissions(Permission.MANAGE_STUDENT_RECORDS)
  @ApiOperation({ summary: 'Create or update alumni information' })
  upsertAlumni(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AlumniDto,
    @CurrentUser('id') actorId: string,
  ) {
    return this.studentsService.upsertAlumni(id, dto, actorId);
  }
}