import {
  Controller,
  ForbiddenException,
  Get,
  Query,
  Res,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { Response } from 'express';
import { Permission, PermissionKey } from '@university-erp/shared';
import { Permissions } from '../common/decorators/permissions.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { AccessControlService } from '../authorization/access-control.service';
import { ReportsService } from './reports.service';
import { ReportsExportService, ReportFormat } from './reports-export.service';

const REPORT_PERMISSION: Record<string, PermissionKey> = {
  admissions: Permission.VIEW_ACADEMIC_REPORTS,
  students: Permission.VIEW_ACADEMIC_REPORTS,
  attendance: Permission.VIEW_ACADEMIC_REPORTS,
  academics: Permission.VIEW_ACADEMIC_REPORTS,
  faculty: Permission.VIEW_ACADEMIC_REPORTS,
  finance: Permission.VIEW_FINANCE_REPORTS,
  revenue: Permission.VIEW_FINANCE_REPORTS,
  hr: Permission.VIEW_HR_REPORTS,
};

@ApiTags('reports')
@ApiBearerAuth()
@Controller('reports')
export class ReportsController {
  constructor(
    private readonly reports: ReportsService,
    private readonly exportService: ReportsExportService,
    private readonly accessControl: AccessControlService,
  ) {}

  // ---------------------------------------------------------------- Admissions

  @Get('admissions')
  @Permissions(Permission.VIEW_REPORTS, Permission.VIEW_ACADEMIC_REPORTS)
  @ApiOperation({ summary: 'Admissions funnel: applications by status, source, program, month' })
  admissions() {
    return this.reports.admissionsReport();
  }

  // ----------------------------------------------------------------- Students

  @Get('students')
  @Permissions(Permission.VIEW_REPORTS, Permission.VIEW_ACADEMIC_REPORTS)
  @ApiOperation({ summary: 'Student population by status, gender, program, campus, intake' })
  students() {
    return this.reports.studentsReport();
  }

  // ---------------------------------------------------------------- Attendance

  @Get('attendance')
  @Permissions(Permission.VIEW_REPORTS, Permission.VIEW_ACADEMIC_REPORTS)
  @ApiOperation({ summary: 'Attendance rates by course, program and month' })
  attendance() {
    return this.reports.attendanceReport();
  }

  // ------------------------------------------------------------------- Finance

  @Get('finance')
  @Permissions(Permission.VIEW_REPORTS, Permission.VIEW_FINANCE_REPORTS)
  @ApiOperation({ summary: 'Finance position: billed, collected, outstanding by fee type' })
  finance() {
    return this.reports.financeReport();
  }

  // ------------------------------------------------------------------- Revenue

  @Get('revenue')
  @Permissions(Permission.VIEW_REPORTS, Permission.VIEW_FINANCE_REPORTS)
  @ApiOperation({ summary: 'Revenue by fee type, monthly trend and outstanding aging' })
  revenue() {
    return this.reports.revenueReport();
  }

  // ------------------------------------------------------------------------ HR

  @Get('hr')
  @Permissions(Permission.VIEW_REPORTS, Permission.VIEW_HR_REPORTS)
  @ApiOperation({ summary: 'Workforce, contracts, leave, performance and recruitment' })
  hr() {
    return this.reports.hrReport();
  }

  // ------------------------------------------------------------------ Academics

  @Get('academics')
  @Permissions(Permission.VIEW_REPORTS, Permission.VIEW_ACADEMIC_REPORTS)
  @ApiOperation({ summary: 'Academic performance: pass rate, grade distribution, by course/program' })
  academics() {
    return this.reports.academicsReport();
  }

  // ------------------------------------------------------------------- Faculty

  @Get('faculty')
  @Permissions(Permission.VIEW_REPORTS, Permission.VIEW_ACADEMIC_REPORTS)
  @ApiOperation({ summary: 'Faculty performance: workload, student scores and attendance' })
  faculty() {
    return this.reports.facultyReport();
  }

  // -------------------------------------------------------------------- Export

  @Get('export')
  @Permissions(Permission.VIEW_REPORTS)
  @ApiOperation({ summary: 'Download a report as CSV, XLSX or PDF' })
  @ApiQuery({ name: 'type', enum: Object.keys(REPORT_PERMISSION), required: true })
  @ApiQuery({ name: 'format', enum: ['csv', 'xlsx', 'pdf'], required: true })
  async exportReport(
    @Query('type') type: string,
    @Query('format') format: ReportFormat,
    @CurrentUser('id') actorId: string,
    @Res() res: Response,
  ) {
    const required = REPORT_PERMISSION[type];
    if (!required) throw new ForbiddenException('Unsupported report type');

    const effective = await this.accessControl.effectivePermissions(actorId);
    if (!effective.includes(required)) {
      throw new ForbiddenException('Insufficient permissions for this report');
    }

    const report = await this.reportData(type);
    const sections = this.reports.buildSections(type, report);
    const file = await this.exportService.render(type, format, sections);

    res.set({
      'Content-Type': file.mime,
      'Content-Disposition': `attachment; filename="${type}-report.${file.extension}"`,
      'Content-Length': file.buffer.length.toString(),
    });
    res.end(file.buffer);
  }

  private async reportData(type: string): Promise<Record<string, unknown>> {
    switch (type) {
      case 'admissions':
        return this.reports.admissionsReport() as Promise<Record<string, unknown>>;
      case 'students':
        return this.reports.studentsReport() as Promise<Record<string, unknown>>;
      case 'attendance':
        return this.reports.attendanceReport() as Promise<Record<string, unknown>>;
      case 'finance':
        return this.reports.financeReport() as Promise<Record<string, unknown>>;
      case 'revenue':
        return this.reports.revenueReport() as Promise<Record<string, unknown>>;
      case 'hr':
        return this.reports.hrReport() as Promise<Record<string, unknown>>;
      case 'academics':
        return this.reports.academicsReport() as Promise<Record<string, unknown>>;
      case 'faculty':
        return this.reports.facultyReport() as Promise<Record<string, unknown>>;
      default:
        throw new ForbiddenException('Unsupported report type');
    }
  }
}