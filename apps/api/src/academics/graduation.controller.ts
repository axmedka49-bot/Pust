import { Controller, Get, Param, ParseUUIDPipe, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Permission } from '@university-erp/shared';
import { AcademicOperationsService } from './academic-operations.service';
import { Permissions } from '../common/decorators/permissions.decorator';

@ApiTags('academics')
@ApiBearerAuth()
@Controller('academics/graduation-audit')
export class GraduationAuditController {
  constructor(private readonly ops: AcademicOperationsService) {}

  @Get()
  @Permissions(Permission.MANAGE_ACADEMIC)
  @ApiOperation({ summary: 'Run graduation audit across students (optionally by program)' })
  auditAll(@Query('programId') programId?: string) {
    return this.ops.auditAll(programId);
  }

  @Get(':studentProfileId')
  @Permissions(Permission.MANAGE_ACADEMIC)
  @ApiOperation({ summary: 'Graduation audit for a single student' })
  auditOne(@Param('studentProfileId', ParseUUIDPipe) id: string) {
    return this.ops.auditStudentById(id);
  }
}