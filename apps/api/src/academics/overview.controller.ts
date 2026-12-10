import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Put } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ArrayUnique, IsArray, IsUUID } from 'class-validator';
import { Permission } from '@university-erp/shared';
import { Permissions } from '../common/decorators/permissions.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { OverviewService } from './overview.service';
import { CalendarService } from './calendar.service';

class ProgramLevelsDto {
  @IsArray()
  @ArrayUnique()
  @IsUUID(undefined, { each: true })
  levelIds: string[];
}

@ApiTags('academics')
@ApiBearerAuth()
@Controller('academics')
@Permissions(Permission.MANAGE_ACADEMIC)
export class OverviewController {
  constructor(
    private readonly overview: OverviewService,
    private readonly calendar: CalendarService,
  ) {}

  @Get('dashboard')
  @ApiOperation({ summary: 'Academic dashboard figures' })
  dashboard() {
    return this.overview.dashboard();
  }

  @Get('staff')
  @ApiOperation({ summary: 'Accounts that can be a dean or head of department' })
  staff() {
    return this.overview.staff();
  }

  @Get('faculties/:id')
  faculty(@Param('id', ParseUUIDPipe) id: string) {
    return this.overview.faculty(id);
  }

  @Get('departments/:id')
  department(@Param('id', ParseUUIDPipe) id: string) {
    return this.overview.department(id);
  }

  @Get('programs/:id')
  program(@Param('id', ParseUUIDPipe) id: string) {
    return this.overview.program(id);
  }

  @Put('programs/:id/levels')
  @ApiOperation({ summary: 'Set the academic levels of a program' })
  setLevels(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ProgramLevelsDto,
    @CurrentUser('id') actorId: string,
  ) {
    return this.calendar.setProgramLevels(id, dto.levelIds, actorId);
  }

  @Post('academic-years/:id/activate')
  @ApiOperation({ summary: 'Make this the university-wide current academic year' })
  activateYear(@Param('id', ParseUUIDPipe) id: string, @CurrentUser('id') actorId: string) {
    return this.calendar.activateYear(id, actorId);
  }

  @Post('academic-years/:id/close')
  @ApiOperation({ summary: 'Close a finished academic year' })
  closeYear(@Param('id', ParseUUIDPipe) id: string, @CurrentUser('id') actorId: string) {
    return this.calendar.closeYear(id, actorId);
  }
}
