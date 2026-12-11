import { BadRequestException, Controller, Get, Param, ParseUUIDPipe, Query, Res } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Response } from 'express';
import { Permission } from '@university-erp/shared';
import { Permissions } from '../common/decorators/permissions.decorator';
import { AcademicReportsService } from './academic-reports.service';
import { ReportsExportService } from './reports-export.service';

const optionalId = new ParseUUIDPipe({ optional: true });

@ApiTags('reports')
@ApiBearerAuth()
@Controller('reports/academic')
export class AcademicReportsController {
  constructor(
    private readonly reports: AcademicReportsService,
    private readonly exports: ReportsExportService,
  ) {}

  @Get(':report')
  @Permissions(Permission.VIEW_ACADEMIC_REPORTS)
  @ApiOperation({ summary: 'An academic report as data, or as an Excel or PDF file with ?format=' })
  async report(
    @Param('report') name: string,
    @Res() res: Response,
    @Query('semesterId', optionalId) semesterId?: string,
    @Query('programId', optionalId) programId?: string,
    @Query('batchId', optionalId) batchId?: string,
    @Query('format') format?: string,
  ) {
    if (format && format !== 'xlsx' && format !== 'pdf') {
      throw new BadRequestException('The format must be xlsx or pdf');
    }
    const table = await this.reports.report(name, { semesterId, programId, batchId });
    if (!format) {
      res.json(table);
      return;
    }
    const file = await this.exports.renderTable(table, format as 'xlsx' | 'pdf');
    res.set({
      'Content-Type': file.mime,
      'Content-Disposition': `attachment; filename="${name}.${file.extension}"`,
      'Content-Length': String(file.buffer.length),
    });
    res.end(file.buffer);
  }
}
