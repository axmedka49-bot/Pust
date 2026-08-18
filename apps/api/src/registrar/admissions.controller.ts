import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Permission } from '@university-erp/shared';
import { AdmissionsService } from './admissions.service';
import { Permissions } from '../common/decorators/permissions.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import {
  ApproveApplicationDto,
  RejectApplicationDto,
  UpdateApplicationDto,
} from './dto/registrar.dto';

@ApiTags('registrar')
@ApiBearerAuth()
@Controller('registrar/admissions')
export class AdmissionsController {
  constructor(private readonly admissions: AdmissionsService) {}

  @Get()
  @Permissions(Permission.MANAGE_ADMISSIONS)
  @ApiOperation({ summary: 'List admission applications' })
  findAll(
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Query('search') search?: string,
    @Query('status') status?: string,
  ) {
    return this.admissions.findAll({
      page: page ? Number(page) : undefined,
      limit: limit ? Number(limit) : undefined,
      search,
      status,
    });
  }

  @Get(':id')
  @Permissions(Permission.MANAGE_ADMISSIONS)
  @ApiOperation({ summary: 'Get a single application' })
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.admissions.findById(id);
  }

  @Patch(':id')
  @Permissions(Permission.MANAGE_ADMISSIONS)
  @ApiOperation({ summary: 'Update application details / intake details' })
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateApplicationDto,
    @CurrentUser('id') actorId: string,
  ) {
    return this.admissions.update(id, dto, actorId);
  }

  @Post(':id/review')
  @Permissions(Permission.MANAGE_ADMISSIONS)
  @ApiOperation({ summary: 'Move an application to reviewing' })
  review(@Param('id', ParseUUIDPipe) id: string, @CurrentUser('id') actorId: string) {
    return this.admissions.review(id, actorId);
  }

  @Post(':id/approve')
  @Permissions(Permission.MANAGE_ADMISSIONS)
  @ApiOperation({ summary: 'Approve and enroll an applicant (creates user + student)' })
  approve(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ApproveApplicationDto,
    @CurrentUser('id') actorId: string,
  ) {
    return this.admissions.approve(id, dto, actorId);
  }

  @Post(':id/reject')
  @Permissions(Permission.MANAGE_ADMISSIONS)
  @ApiOperation({ summary: 'Reject an application' })
  reject(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: RejectApplicationDto,
    @CurrentUser('id') actorId: string,
  ) {
    return this.admissions.reject(id, dto, actorId);
  }

  @Post(':id/withdraw')
  @Permissions(Permission.MANAGE_ADMISSIONS)
  @ApiOperation({ summary: 'Withdraw an application' })
  withdraw(@Param('id', ParseUUIDPipe) id: string, @CurrentUser('id') actorId: string) {
    return this.admissions.withdraw(id, actorId);
  }
}