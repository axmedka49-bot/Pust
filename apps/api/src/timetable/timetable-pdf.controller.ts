import { Controller, Get, Query, Res } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Response } from 'express';
import { Permission } from '@university-erp/shared';
import { TimetablePdfService } from './timetable-pdf.service';
import { Permissions } from '../common/decorators/permissions.decorator';

@ApiTags('timetable')
@ApiBearerAuth()
@Controller('timetable/export')
export class TimetablePdfController {
  constructor(private readonly pdf: TimetablePdfService) {}

  @Get('weekly-pdf')
  @Permissions(Permission.MANAGE_TIMETABLE)
  @ApiOperation({ summary: 'Download the weekly timetable as PDF' })
  async weeklyPdf(@Query('semesterId') semesterId: string, @Res() res: Response) {
    const buffer = await this.pdf.weeklyPdf(semesterId || undefined);
    res.set({
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="timetable-weekly${semesterId ? '-' + semesterId : ''}.pdf"`,
      'Content-Length': buffer.length.toString(),
    });
    res.end(buffer);
  }
}