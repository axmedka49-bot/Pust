import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Put, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  ArrayMaxSize,
  ArrayNotEmpty,
  IsArray,
  IsBoolean,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  Min,
} from 'class-validator';
import { Permission } from '@university-erp/shared';
import { Permissions } from '../common/decorators/permissions.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { SemesterRegistrationService } from './semester-registration.service';

class FilterDto {
  @IsUUID()
  semesterId: string;

  @IsOptional() @IsString() facultyId?: string;
  @IsOptional() @IsString() departmentId?: string;
  @IsOptional() @IsString() programId?: string;
  @IsOptional() @IsString() batchId?: string;
  @IsOptional() @IsString() sectionId?: string;
  @IsOptional() @IsString() search?: string;
}

class ListDto extends FilterDto {
  @IsOptional() @IsString() registered?: string;
  @IsOptional() @IsString() page?: string;
}

class BulkDto extends FilterDto {
  @IsOptional()
  @IsBoolean()
  registerCourses?: boolean;
}

class RegisterDto {
  @IsUUID()
  semesterId: string;

  @IsArray()
  @ArrayNotEmpty()
  @ArrayMaxSize(500)
  @IsUUID(undefined, { each: true })
  studentProfileIds: string[];

  @IsOptional()
  @IsBoolean()
  registerCourses?: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  overrideReason?: string;
}

class WithdrawDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(500)
  reason: string;
}

class PolicyDto {
  @IsOptional() @IsBoolean() requireFinancialClearance?: boolean;
  @IsOptional() @IsNumber() @Min(0) allowedBalance?: number;
  @IsOptional() @IsBoolean() enforceRegistrationWindow?: boolean;
  @IsOptional() @IsBoolean() requireBatch?: boolean;
  @IsOptional() @IsNumber() @Min(0) retakeFlatFee?: number;
  @IsOptional() @IsNumber() @Min(0) retakeFeePerCredit?: number;
  @IsOptional() @IsInt() @Min(0) maxCourseAttempts?: number;
  @IsOptional() @IsBoolean() allowPassedRetake?: boolean;
}

@ApiTags('academics/semester-registrations')
@ApiBearerAuth()
@Controller('academics/semester-registrations')
@Permissions(Permission.MANAGE_ACADEMIC)
export class SemesterRegistrationController {
  constructor(private readonly registrations: SemesterRegistrationService) {}

  @Get()
  @ApiOperation({ summary: 'Students with their eligibility for a semester' })
  list(@Query() { semesterId, page, ...filters }: ListDto) {
    return this.registrations.candidates(semesterId, filters, Number(page) || 1);
  }

  @Get('policy')
  policy() {
    return this.registrations.policy();
  }

  @Put('policy')
  setPolicy(@Body() dto: PolicyDto, @CurrentUser('id') actorId: string) {
    return this.registrations.setPolicy({ ...dto }, actorId);
  }

  @Post()
  register(@Body() { semesterId, studentProfileIds, ...options }: RegisterDto, @CurrentUser('id') actorId: string) {
    return this.registrations.register(semesterId, studentProfileIds, options, actorId);
  }

  @Post('bulk')
  @ApiOperation({ summary: 'Register every eligible student matching the filters' })
  bulk(@Body() { semesterId, registerCourses, ...filters }: BulkDto, @CurrentUser('id') actorId: string) {
    return this.registrations.registerMatching(semesterId, filters, { registerCourses }, actorId);
  }

  @Post(':id/withdraw')
  withdraw(@Param('id', ParseUUIDPipe) id: string, @Body() dto: WithdrawDto, @CurrentUser('id') actorId: string) {
    return this.registrations.withdraw(id, dto.reason, actorId);
  }
}
