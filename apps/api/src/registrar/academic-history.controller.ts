import { Controller, Get, Param, ParseUUIDPipe, Res } from '@nestjs/common';
import { Response } from 'express';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Permission } from '@university-erp/shared';
import { AcademicHistoryService } from './academic-history.service';
import { Permissions } from '../common/decorators/permissions.decorator';
import { sendPdf } from '../academics/transcript';
import { AccessControlService } from '../authorization/access-control.service';
import { CurrentUser } from '../common/decorators/current-user.decorator';

@ApiTags('registrar')
@ApiBearerAuth()
@Controller('registrar/students')
export class AcademicHistoryController {
  constructor(
    private readonly historyService: AcademicHistoryService,
    private readonly access: AccessControlService,
  ) {}

  @Get(':studentProfileId/transcript')
  @Permissions(Permission.VIEW_STUDENT_RECORDS)
  @ApiOperation({ summary: "A student's transcript as a PDF" })
  async transcript(
    @Param('studentProfileId', ParseUUIDPipe) id: string,
    @CurrentUser('id') userId: string,
    @Res() res: Response,
  ) {
    await this.access.assertStudent(userId, id);
    sendPdf(res, 'transcript.pdf', await this.historyService.transcript(id));
  }

  @Get(':studentProfileId/history')
  @Permissions(Permission.VIEW_STUDENT_RECORDS)
  @ApiOperation({ summary: 'Get the full academic record for a student' })
  async history(@Param('studentProfileId', ParseUUIDPipe) id: string, @CurrentUser('id') userId: string) {
    await this.access.assertStudent(userId, id);
    return this.historyService.history(id);
  }
}