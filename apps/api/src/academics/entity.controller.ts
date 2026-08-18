import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Type,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Permission } from '@university-erp/shared';
import { AcademicsService } from './academics.service';
import { Permissions } from '../common/decorators/permissions.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';

function createController({ path }: { path: string }): Type<any> {
  @ApiTags(`academics/${path}`)
  @ApiBearerAuth()
  @Controller(`academics/${path}`)
  class EntityController {
    constructor(private readonly academics: AcademicsService) {}

    @Get()
    @Permissions(Permission.MANAGE_ACADEMIC)
    list(@Query('page') page?: string, @Query('limit') limit?: string) {
      return this.academics.list(path, page ? Number(page) : undefined, limit ? Number(limit) : undefined);
    }

    @Post()
    @Permissions(Permission.MANAGE_ACADEMIC)
    create(@Body() body: Record<string, unknown>, @CurrentUser('id') actorId?: string) {
      return this.academics.create(path, body, actorId);
    }

    @Patch(':id')
    @Permissions(Permission.MANAGE_ACADEMIC)
    update(
      @Param('id') id: string,
      @Body() body: Record<string, unknown>,
      @CurrentUser('id') actorId?: string,
    ) {
      return this.academics.update(path, id, body, actorId);
    }

    @Delete(':id')
    @Permissions(Permission.MANAGE_ACADEMIC)
    remove(@Param('id') id: string, @CurrentUser('id') actorId?: string) {
      return this.academics.remove(path, id, actorId);
    }
  }
  return EntityController;
}

export function buildEntityControllers(paths: string[]): Type<any>[] {
  return paths.map((p) => createController({ path: p }));
}