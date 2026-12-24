import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ClearanceExceptionKind, ClearancePurpose } from '@prisma/client';
import { IsArray, IsBoolean, IsDateString, IsEnum, IsNumber, IsOptional, IsString, IsUUID, Max, Min, MinLength } from 'class-validator';
import { Permission } from '@university-erp/shared';
import { ClearanceService } from './clearance.service';
import { Permissions } from '../common/decorators/permissions.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';

class PolicyDto {
  @IsOptional() @IsBoolean() required?: boolean;
  @IsOptional() @IsNumber() @Min(0) allowedBalance?: number;
  @IsOptional() @IsBoolean() overdueOnly?: boolean;
  @IsOptional() @IsNumber() @Min(0) @Max(100) minPaidPercent?: number;
}

class ExceptionDto {
  @IsUUID() studentProfileId: string;
  @IsEnum(ClearanceExceptionKind) kind: ClearanceExceptionKind;
  @IsOptional() @IsString() sponsorName?: string;
  @IsString() @MinLength(3) reason: string;
  @IsOptional() @IsArray() @IsEnum(ClearancePurpose, { each: true }) purposes?: ClearancePurpose[];
  @IsOptional() @IsDateString() validUntil?: string;
}

@ApiTags('finance')
@ApiBearerAuth()
@Controller('finance/clearance')
export class ClearanceController {
  constructor(private readonly clearance: ClearanceService) {}

  @Get('policies')
  @Permissions(Permission.MANAGE_FINANCE)
  @ApiOperation({ summary: 'Clearance rules for registration, examinations, results and graduation' })
  policies() {
    return this.clearance.policies();
  }

  @Patch('policies/:purpose')
  @Permissions(Permission.MANAGE_CLEARANCE)
  @ApiOperation({ summary: 'Change the rule for one purpose' })
  updatePolicy(@Param('purpose') purpose: ClearancePurpose, @Body() dto: PolicyDto, @CurrentUser('id') actorId: string) {
    return this.clearance.updatePolicy(purpose, dto, actorId);
  }

  @Get('students')
  @Permissions(Permission.MANAGE_FINANCE)
  @ApiOperation({ summary: 'Students with their clearance status for a purpose' })
  list(
    @Query('purpose') purpose: ClearancePurpose = 'REGISTRATION',
    @Query('search') search?: string,
    @Query('programId') programId?: string,
    @Query('batchId') batchId?: string,
    @Query('semesterId') semesterId?: string,
    @Query('status') status?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.clearance.list({ purpose, search, programId, batchId, semesterId, status, page: page ? Number(page) : undefined, limit: limit ? Number(limit) : undefined });
  }

  @Get('students/:studentProfileId')
  @Permissions(Permission.MANAGE_FINANCE)
  @ApiOperation({ summary: "One student's status for every purpose" })
  overview(@Param('studentProfileId', ParseUUIDPipe) id: string) {
    return this.clearance.overview(id);
  }

  @Get('exceptions')
  @Permissions(Permission.MANAGE_FINANCE)
  @ApiOperation({ summary: 'Exemptions, sponsors and holds' })
  exceptions(@Query('studentProfileId') studentProfileId?: string, @Query('active') active?: string) {
    return this.clearance.listExceptions({ studentProfileId, active: active === 'true' });
  }

  @Post('exceptions')
  @Permissions(Permission.MANAGE_CLEARANCE)
  @ApiOperation({ summary: 'Exempt a student, record a sponsor, or put a payment under review' })
  createException(@Body() dto: ExceptionDto, @CurrentUser('id') actorId: string) {
    return this.clearance.createException(dto, actorId);
  }

  @Post('exceptions/:id/revoke')
  @Permissions(Permission.MANAGE_CLEARANCE)
  @ApiOperation({ summary: 'End an exemption, sponsorship or hold (the record is kept)' })
  revoke(@Param('id', ParseUUIDPipe) id: string, @CurrentUser('id') actorId: string) {
    return this.clearance.revokeException(id, actorId);
  }
}
