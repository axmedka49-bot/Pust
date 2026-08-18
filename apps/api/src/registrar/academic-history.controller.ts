import { Controller, Get, Param, ParseUUIDPipe } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Permission } from '@university-erp/shared';
import { AcademicHistoryService } from './academic-history.service';
import { Permissions } from '../common/decorators/permissions.decorator';

@ApiTags('registrar')
@ApiBearerAuth()
@Controller('registrar/students')
export class AcademicHistoryController {
  constructor(private readonly historyService: AcademicHistoryService) {}

  @Get(':studentProfileId/history')
  @Permissions(Permission.VIEW_STUDENT_RECORDS)
  @ApiOperation({ summary: 'Get the full academic record for a student' })
  history(@Param('studentProfileId', ParseUUIDPipe) id: string) {
    return this.historyService.history(id);
  }
}