import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Permission } from '@university-erp/shared';
import { EnrollmentService } from './enrollment.service';
import { Permissions } from '../common/decorators/permissions.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { EnrollStudentDto } from './dto/registrar.dto';

@ApiTags('registrar')
@ApiBearerAuth()
@Controller('registrar/enrollments')
export class EnrollmentController {
  constructor(private readonly enrollment: EnrollmentService) {}

  @Get()
  @Permissions(Permission.MANAGE_ACADEMIC)
  @ApiOperation({ summary: 'List course enrollments' })
  findAll(
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Query('semesterId') semesterId?: string,
    @Query('status') status?: string,
    @Query('search') search?: string,
    @Query('facultyId') facultyId?: string,
    @Query('departmentId') departmentId?: string,
    @Query('courseId') courseId?: string,
  ) {
    return this.enrollment.findAll({
      page: page ? Number(page) : undefined,
      limit: limit ? Number(limit) : undefined,
      semesterId,
      status,
      search,
      facultyId,
      departmentId,
      courseId,
    });
  }

  @Post()
  @Permissions(Permission.MANAGE_ACADEMIC)
  @ApiOperation({ summary: 'Register a student to a course' })
  enroll(@Body() dto: EnrollStudentDto, @CurrentUser('id') actorId: string) {
    return this.enrollment.enroll(dto, actorId);
  }

  @Post(':id/drop')
  @Permissions(Permission.MANAGE_ACADEMIC)
  @ApiOperation({ summary: 'Drop a course enrollment' })
  drop(@Param('id', ParseUUIDPipe) id: string, @CurrentUser('id') actorId: string) {
    return this.enrollment.drop(id, actorId);
  }
}