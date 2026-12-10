import { BadRequestException, Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post, Put } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayNotEmpty,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { Permission } from '@university-erp/shared';
import { Permissions } from '../common/decorators/permissions.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { ProgressionService } from './progression.service';
import { gradeBands } from './results.util';

const OUTCOMES = ['PROMOTED', 'CONDITIONAL', 'PROBATION', 'REPEAT', 'PENDING'] as const;

class PolicyDto {
  @IsOptional() @IsUUID() programId?: string;
  @IsOptional() @IsNumber() @Min(0) @Max(5) minCgpa?: number;
  @IsOptional() @IsInt() @Min(0) promoteMaxFailed?: number;
  @IsOptional() @IsInt() @Min(0) conditionalMaxFailed?: number;
  @IsOptional() @IsNumber() @Min(0) @Max(5) repeatBelowGpa?: number;
  @IsOptional() @IsInt() @Min(0) minSemesterCredits?: number;
  @IsOptional() @IsBoolean() requireSeparateApprover?: boolean;
}

class RunDto {
  @IsUUID() fromSemesterId: string;
  @IsUUID() toSemesterId: string;
  @IsOptional() @IsString() facultyId?: string;
  @IsOptional() @IsString() departmentId?: string;
  @IsOptional() @IsString() programId?: string;
  @IsOptional() @IsString() batchId?: string;
  @IsOptional() @IsString() sectionId?: string;
}

class DecisionDto {
  @IsIn(OUTCOMES)
  decision: (typeof OUTCOMES)[number];

  @IsString()
  @IsNotEmpty()
  @MaxLength(500)
  reason: string;
}

class ExecuteDto {
  @IsOptional() @IsBoolean() registerCourses?: boolean;
}

class BandDto {
  @IsString() @IsNotEmpty() @MaxLength(5) letter: string;
  @IsNumber() @Min(0) @Max(100) minScore: number;
  @IsNumber() @Min(0) @Max(5) points: number;
}

class ScaleDto {
  @IsArray()
  @ArrayNotEmpty()
  @ArrayMaxSize(30)
  @ValidateNested({ each: true })
  @Type(() => BandDto)
  bands: BandDto[];
}

@ApiTags('academics/progression')
@ApiBearerAuth()
@Controller('academics/progression')
@Permissions(Permission.MANAGE_ACADEMIC)
export class ProgressionController {
  constructor(private readonly progression: ProgressionService) {}

  @Get('policies')
  policies() {
    return this.progression.policies();
  }

  @Put('policies')
  savePolicy(@Body() { programId, ...rules }: PolicyDto, @CurrentUser('id') actorId: string) {
    return this.progression.savePolicy(programId, rules, actorId);
  }

  @Delete('policies/:programId')
  removePolicy(@Param('programId', ParseUUIDPipe) programId: string, @CurrentUser('id') actorId: string) {
    return this.progression.removePolicy(programId, actorId);
  }

  @Get('runs')
  runs() {
    return this.progression.runs();
  }

  @Post('runs')
  create(@Body() { fromSemesterId, toSemesterId, ...scope }: RunDto, @CurrentUser('id') actorId: string) {
    return this.progression.create(fromSemesterId, toSemesterId, scope, actorId);
  }

  @Get('runs/:id')
  detail(@Param('id', ParseUUIDPipe) id: string) {
    return this.progression.detail(id);
  }

  @Post('runs/:id/evaluate')
  evaluate(@Param('id', ParseUUIDPipe) id: string, @CurrentUser('id') actorId: string) {
    return this.progression.reevaluate(id, actorId);
  }

  @Patch('runs/:id/entries/:entryId')
  decide(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('entryId', ParseUUIDPipe) entryId: string,
    @Body() dto: DecisionDto,
    @CurrentUser('id') actorId: string,
  ) {
    return this.progression.decide(id, entryId, dto.decision, dto.reason, actorId);
  }

  @Post('runs/:id/entries/:entryId/correct')
  correct(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('entryId', ParseUUIDPipe) entryId: string,
    @Body() dto: DecisionDto,
    @CurrentUser('id') actorId: string,
  ) {
    return this.progression.correct(id, entryId, dto.decision, dto.reason, actorId);
  }

  @Post('runs/:id/submit')
  submit(@Param('id', ParseUUIDPipe) id: string, @CurrentUser('id') actorId: string) {
    return this.progression.submit(id, actorId);
  }

  @Post('runs/:id/return')
  sendBack(@Param('id', ParseUUIDPipe) id: string, @CurrentUser('id') actorId: string) {
    return this.progression.sendBack(id, actorId);
  }

  @Post('runs/:id/approve')
  approve(@Param('id', ParseUUIDPipe) id: string, @CurrentUser('id') actorId: string) {
    return this.progression.approve(id, actorId);
  }

  @Post('runs/:id/cancel')
  cancel(@Param('id', ParseUUIDPipe) id: string, @CurrentUser('id') actorId: string) {
    return this.progression.cancel(id, actorId);
  }

  @Post('runs/:id/execute')
  execute(@Param('id', ParseUUIDPipe) id: string, @Body() dto: ExecuteDto, @CurrentUser('id') actorId: string) {
    return this.progression.execute(id, dto.registerCourses ?? true, actorId);
  }
}

@ApiTags('academics/grading-scale')
@ApiBearerAuth()
@Controller('academics/grading-scale')
@Permissions(Permission.MANAGE_ACADEMIC)
export class GradingController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  @Get()
  bands() {
    return gradeBands(this.prisma);
  }

  @Put()
  async replace(@Body() { bands }: ScaleDto, @CurrentUser('id') actorId: string) {
    const sorted = [...bands].sort((a, b) => b.minScore - a.minScore);
    if (sorted[sorted.length - 1].minScore !== 0) {
      throw new BadRequestException('One grade must start at a score of 0');
    }
    if (new Set(sorted.map((b) => b.letter.trim())).size !== sorted.length) {
      throw new BadRequestException('Each grade letter must be unique');
    }
    if (new Set(sorted.map((b) => b.minScore)).size !== sorted.length) {
      throw new BadRequestException('Two grades cannot start at the same score');
    }
    if (sorted.some((b, i) => i > 0 && b.points > sorted[i - 1].points)) {
      throw new BadRequestException('A lower score cannot earn more points than a higher one');
    }
    if (sorted[sorted.length - 1].points !== 0) {
      throw new BadRequestException('The lowest grade is the fail grade and carries 0 points');
    }
    await this.prisma.$transaction([
      this.prisma.gradeBand.deleteMany(),
      this.prisma.gradeBand.createMany({
        data: sorted.map((b) => ({ letter: b.letter.trim(), minScore: b.minScore, points: b.points })),
      }),
    ]);
    await this.audit.record({
      userId: actorId,
      action: 'academic.gradingScale.update',
      entityType: 'GradeBand',
      meta: { bands: sorted.length },
    });
    return gradeBands(this.prisma);
  }
}
