import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Permission } from '@university-erp/shared';
import { RoomsService } from './rooms.service';
import { Permissions } from '../common/decorators/permissions.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { RoomCreateDto, RoomUpdateDto } from './dto/timetable.dto';

@ApiTags('timetable')
@ApiBearerAuth()
@Controller('timetable/rooms')
export class RoomsController {
  constructor(private readonly rooms: RoomsService) {}

  @Get()
  @Permissions(Permission.MANAGE_TIMETABLE)
  @ApiOperation({ summary: 'List rooms' })
  findAll(
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Query('search') search?: string,
    @Query('active') active?: string,
    @Query('type') type?: string,
  ) {
    return this.rooms.findAll({ page: page ? Number(page) : undefined, limit: limit ? Number(limit) : undefined, search, active, type });
  }

  @Post()
  @Permissions(Permission.MANAGE_TIMETABLE)
  @ApiOperation({ summary: 'Create a room' })
  create(@Body() dto: RoomCreateDto, @CurrentUser('id') actorId: string) {
    return this.rooms.create(dto, actorId);
  }

  @Get(':id')
  @Permissions(Permission.MANAGE_TIMETABLE)
  @ApiOperation({ summary: 'Get a room' })
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.rooms.findById(id);
  }

  @Patch(':id')
  @Permissions(Permission.MANAGE_TIMETABLE)
  @ApiOperation({ summary: 'Update a room' })
  update(@Param('id', ParseUUIDPipe) id: string, @Body() dto: RoomUpdateDto, @CurrentUser('id') actorId: string) {
    return this.rooms.update(id, dto, actorId);
  }

  @Delete(':id')
  @Permissions(Permission.MANAGE_TIMETABLE)
  @ApiOperation({ summary: 'Delete a room' })
  remove(@Param('id', ParseUUIDPipe) id: string, @CurrentUser('id') actorId: string) {
    return this.rooms.remove(id, actorId);
  }
}