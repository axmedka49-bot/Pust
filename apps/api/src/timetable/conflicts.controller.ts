import { Controller, Get, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Permission } from '@university-erp/shared';
import { Permissions } from '../common/decorators/permissions.decorator';
import { ConflictsService } from './conflicts.service';

@ApiTags('timetable')
@ApiBearerAuth()
@Controller('timetable/conflicts')
export class ConflictsController {
  constructor(private readonly conflicts: ConflictsService) {}

  @Get()
  @Permissions(Permission.MANAGE_TIMETABLE)
  @ApiOperation({ summary: 'Detect scheduling conflicts (room / lecturer / student)' })
  detect(@Query('semesterId') semesterId?: string) {
    return this.conflicts.detectForSemester(semesterId);
  }
}