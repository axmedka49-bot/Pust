import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Permission } from '@university-erp/shared';
import { SlotsService } from './slots.service';
import { Permissions } from '../common/decorators/permissions.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { SlotCreateDto, SlotUpdateDto } from './dto/timetable.dto';

@ApiTags('timetable')
@ApiBearerAuth()
@Controller('timetable/slots')
export class SlotsController {
  constructor(private readonly slots: SlotsService) {}

  @Get()
  @Permissions(Permission.MANAGE_TIMETABLE)
  @ApiOperation({ summary: 'List timetable slots' })
  findAll(
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Query('semesterId') semesterId?: string,
    @Query('courseId') courseId?: string,
    @Query('sectionId') sectionId?: string,
    @Query('lecturerId') lecturerId?: string,
    @Query('roomId') roomId?: string,
    @Query('dayOfWeek') dayOfWeek?: string,
  ) {
    return this.slots.findAll({
      page: page ? Number(page) : undefined,
      limit: limit ? Number(limit) : undefined,
      semesterId,
      courseId,
      sectionId,
      lecturerId,
      roomId,
      dayOfWeek,
    });
  }

  @Post()
  @Permissions(Permission.MANAGE_TIMETABLE)
  @ApiOperation({ summary: 'Create a slot (validated against conflicts)' })
  create(@Body() dto: SlotCreateDto, @CurrentUser('id') actorId: string) {
    return this.slots.create(dto, actorId);
  }

  @Get(':id')
  @Permissions(Permission.MANAGE_TIMETABLE)
  @ApiOperation({ summary: 'Get a slot' })
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.slots.findById(id);
  }

  @Patch(':id')
  @Permissions(Permission.MANAGE_TIMETABLE)
  @ApiOperation({ summary: 'Update a slot (validated against conflicts)' })
  update(@Param('id', ParseUUIDPipe) id: string, @Body() dto: SlotUpdateDto, @CurrentUser('id') actorId: string) {
    return this.slots.update(id, dto, actorId);
  }

  @Delete(':id')
  @Permissions(Permission.MANAGE_TIMETABLE)
  @ApiOperation({ summary: 'Delete a slot' })
  remove(@Param('id', ParseUUIDPipe) id: string, @CurrentUser('id') actorId: string) {
    return this.slots.remove(id, actorId);
  }
}