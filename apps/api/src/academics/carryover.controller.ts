import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { IsOptional, IsUUID } from 'class-validator';
import { Permission } from '@university-erp/shared';
import { Permissions } from '../common/decorators/permissions.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { CarryoverService } from './carryover.service';

class CarryoverDto {
  @IsUUID() courseId: string;
  @IsUUID() semesterId: string;
  @IsOptional() @IsUUID() offeringCourseId?: string;
}

@ApiTags('academics/carryover')
@ApiBearerAuth()
@Controller('academics/carryover')
@Permissions(Permission.MANAGE_ACADEMIC)
export class CarryoverController {
  constructor(private readonly carryover: CarryoverService) {}

  @Get()
  students(
    @Query('programId') programId?: string,
    @Query('batchId') batchId?: string,
    @Query('search') search?: string,
    @Query('page') page?: string,
  ) {
    return this.carryover.students({ programId, batchId, search }, Number(page) || 1);
  }

  @Get('students/:id')
  student(@Param('id', ParseUUIDPipe) id: string) {
    return this.carryover.student(id);
  }

  @Post('students/:id')
  register(@Param('id', ParseUUIDPipe) id: string, @Body() dto: CarryoverDto, @CurrentUser('id') actorId: string) {
    return this.carryover.register(id, dto, actorId);
  }

  @Post('registrations/:id/cancel')
  cancel(@Param('id', ParseUUIDPipe) id: string, @CurrentUser('id') actorId: string) {
    return this.carryover.cancel(id, actorId);
  }
}
