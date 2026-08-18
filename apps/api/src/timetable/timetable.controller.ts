import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Permission } from '@university-erp/shared';
import { TimetableViewService } from './timetable.service';
import { Permissions } from '../common/decorators/permissions.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { AutoScheduleDto } from './dto/timetable.dto';

@ApiTags('timetable')
@ApiBearerAuth()
@Controller('timetable')
export class TimetableViewController {
  constructor(private readonly timetable: TimetableViewService) {}

  @Get('lecturers')
  @ApiOperation({ summary: 'List lecturers for scheduling' })
  lecturers() {
    return this.timetable.lecturers();
  }

  @Get('weekly')
  @ApiOperation({ summary: 'Weekly timetable grid' })
  weekly(@Query('semesterId') semesterId?: string) {
    return this.timetable.weekly(semesterId);
  }

  @Get('calendar')
  @ApiOperation({ summary: 'Month calendar view' })
  calendar(@Query('year') year?: string, @Query('month') month?: string) {
    const now = new Date();
    return this.timetable.calendar(Number(year ?? now.getFullYear()), Number(month ?? now.getMonth() + 1));
  }

  @Get('my')
  @ApiOperation({ summary: 'Current student timetable' })
  my(@CurrentUser('id') userId: string) {
    return this.timetable.mySchedule(userId);
  }

  @Get('lecturers/:id/schedule')
  @ApiOperation({ summary: 'Schedule for a specific lecturer' })
  lecturerSchedule(@Param('id', ParseUUIDPipe) id: string) {
    return this.timetable.lecturerSchedule(id);
  }

  @Post('auto-schedule')
  @Permissions(Permission.MANAGE_TIMETABLE)
  @ApiOperation({ summary: 'Automatically schedule courses into free rooms/times' })
  autoSchedule(@Body() dto: AutoScheduleDto, @CurrentUser('id') actorId: string) {
    return this.timetable.autoSchedule(dto, actorId);
  }
}