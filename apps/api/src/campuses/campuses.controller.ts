import { Body, Controller, Delete, Get, Param, Patch, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Permission } from '@university-erp/shared';
import { CampusesService } from './campuses.service';
import { Permissions } from '../common/decorators/permissions.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { CreateCampusDto, UpdateCampusDto } from './dto/campus.dto';

@ApiTags('campuses')
@ApiBearerAuth()
@Controller('campuses')
export class CampusesController {
  constructor(private readonly campusesService: CampusesService) {}

  @Get()
  @Permissions(Permission.MANAGE_CAMPUSES)
  @ApiOperation({ summary: 'List all campuses' })
  findAll() {
    return this.campusesService.findAll();
  }

  @Get(':id')
  @Permissions(Permission.MANAGE_CAMPUSES)
  @ApiOperation({ summary: 'Get a campus' })
  findOne(@Param('id') id: string) {
    return this.campusesService.findById(id);
  }

  @Post()
  @Permissions(Permission.MANAGE_CAMPUSES)
  @ApiOperation({ summary: 'Create a campus' })
  create(@Body() dto: CreateCampusDto, @CurrentUser('id') actorId: string) {
    return this.campusesService.create(dto, actorId);
  }

  @Patch(':id')
  @Permissions(Permission.MANAGE_CAMPUSES)
  @ApiOperation({ summary: 'Update a campus' })
  update(
    @Param('id') id: string,
    @Body() dto: UpdateCampusDto,
    @CurrentUser('id') actorId: string,
  ) {
    return this.campusesService.update(id, dto, actorId);
  }

  @Delete(':id')
  @Permissions(Permission.MANAGE_CAMPUSES)
  @ApiOperation({ summary: 'Delete a campus (only when unused)' })
  remove(@Param('id') id: string, @CurrentUser('id') actorId: string) {
    return this.campusesService.remove(id, actorId);
  }
}
