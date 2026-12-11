import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Put, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { IsOptional, IsUUID } from 'class-validator';
import { Permission } from '@university-erp/shared';
import { TimetableViewService } from './timetable.service';
import { Permissions } from '../common/decorators/permissions.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { AutoScheduleDto, TimetablePolicyDto } from './dto/timetable.dto';

export class ViewQueryDto {
  @IsOptional() @IsUUID() semesterId?: string;
  @IsOptional() @IsUUID() sectionId?: string;
  @IsOptional() @IsUUID() lecturerId?: string;
  @IsOptional() @IsUUID() roomId?: string;
  @IsOptional() @IsUUID() programId?: string;
}

@ApiTags('timetable')
@ApiBearerAuth()
@Controller('timetable')
export class TimetableViewController {
  constructor(private readonly timetable: TimetableViewService) {}

  @Get('options')
  @Permissions(Permission.MANAGE_TIMETABLE)
  options() {
    return this.timetable.options();
  }

  @Get('policy')
  @Permissions(Permission.MANAGE_TIMETABLE)
  policy() {
    return this.timetable.policy();
  }

  @Put('policy')
  @Permissions(Permission.MANAGE_TIMETABLE)
  savePolicy(@Body() dto: TimetablePolicyDto, @CurrentUser('id') actorId: string) {
    return this.timetable.savePolicy(dto, actorId);
  }

  @Get('lecturers')
  @Permissions(Permission.MANAGE_TIMETABLE)
  @ApiOperation({ summary: 'List lecturers for scheduling' })
  lecturers() {
    return this.timetable.lecturers();
  }

  @Get('weekly')
  @Permissions(Permission.MANAGE_TIMETABLE)
  @ApiOperation({ summary: 'Weekly timetable, optionally for a section, lecturer, room or program' })
  weekly(@Query() query: ViewQueryDto) {
    return this.timetable.weekly(query);
  }

  @Get('calendar')
  @Permissions(Permission.MANAGE_TIMETABLE)
  @ApiOperation({ summary: 'Month calendar view' })
  calendar(@Query('year') year?: string, @Query('month') month?: string) {
    const now = new Date();
    return this.timetable.calendar(Number(year ?? now.getFullYear()), Number(month ?? now.getMonth() + 1), {});
  }

  /** Open to every signed-in student; it only ever returns their own classes. */
  @Get('my')
  @ApiOperation({ summary: 'Current student timetable' })
  my(@CurrentUser('id') userId: string) {
    return this.timetable.mySchedule(userId);
  }

  @Get('lecturers/:id/schedule')
  @Permissions(Permission.MANAGE_TIMETABLE)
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
