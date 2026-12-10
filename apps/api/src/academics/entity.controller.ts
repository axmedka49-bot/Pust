import { Body, Controller, Delete, Get, Param, Patch, Post, Query, Type } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Permission } from '@university-erp/shared';
import { AcademicsService, ListQuery } from './academics.service';
import { Permissions } from '../common/decorators/permissions.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';

function createController(path: string): Type<unknown> {
  @ApiTags(`academics/${path}`)
  @ApiBearerAuth()
  @Controller(`academics/${path}`)
  @Permissions(Permission.MANAGE_ACADEMIC)
  class EntityController {
    constructor(private readonly academics: AcademicsService) {}

    @Get()
    list(@Query() query: ListQuery) {
      return this.academics.list(path, query);
    }

    @Post()
    create(@Body() body: Record<string, unknown>, @CurrentUser('id') actorId?: string) {
      return this.academics.create(path, body, actorId);
    }

    @Patch(':id')
    update(@Param('id') id: string, @Body() body: Record<string, unknown>, @CurrentUser('id') actorId?: string) {
      return this.academics.update(path, id, body, actorId);
    }

    @Delete(':id')
    remove(@Param('id') id: string, @CurrentUser('id') actorId?: string) {
      return this.academics.remove(path, id, actorId);
    }
  }
  return EntityController;
}

export function buildEntityControllers(paths: string[]): Type<unknown>[] {
  return paths.map(createController);
}
