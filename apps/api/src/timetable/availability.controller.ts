import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Permission } from '@university-erp/shared';
import { AvailabilityService } from './availability.service';
import { Permissions } from '../common/decorators/permissions.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { AvailabilityCreateDto } from './dto/timetable.dto';

@ApiTags('timetable')
@ApiBearerAuth()
@Controller('timetable/availability')
export class AvailabilityController {
  constructor(private readonly availability: AvailabilityService) {}

  @Get()
  @Permissions(Permission.MANAGE_TIMETABLE)
  @ApiOperation({ summary: 'List lecturer availability (optionally for one lecturer)' })
  list(@Query('lecturerId') lecturerId?: string) {
    return this.availability.list(lecturerId);
  }

  @Post(':lecturerId')
  @Permissions(Permission.MANAGE_TIMETABLE)
  @ApiOperation({ summary: 'Add an availability window for a lecturer' })
  create(@Param('lecturerId', ParseUUIDPipe) lecturerId: string, @Body() dto: AvailabilityCreateDto, @CurrentUser('id') actorId: string) {
    return this.availability.create(lecturerId, dto, actorId);
  }

  @Patch(':id')
  @Permissions(Permission.MANAGE_TIMETABLE)
  @ApiOperation({ summary: 'Update an availability window' })
  update(@Param('id', ParseUUIDPipe) id: string, @Body() dto: Partial<AvailabilityCreateDto>, @CurrentUser('id') actorId: string) {
    return this.availability.update(id, dto, actorId);
  }

  @Delete(':id')
  @Permissions(Permission.MANAGE_TIMETABLE)
  @ApiOperation({ summary: 'Remove an availability window' })
  remove(@Param('id', ParseUUIDPipe) id: string, @CurrentUser('id') actorId: string) {
    return this.availability.remove(id, actorId);
  }
}