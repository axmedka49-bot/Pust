import { Controller, Get, Param, ParseUUIDPipe } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Permission } from '@university-erp/shared';
import { Permissions } from '../common/decorators/permissions.decorator';
import { ExamsService } from './exams.service';

/** A student's results for staff. Marks are entered and approved through the mark sheets. */
@ApiTags('exams')
@ApiBearerAuth()
@Controller('exams/students/:studentProfileId')
export class ExamsController {
  constructor(private readonly exams: ExamsService) {}

  @Get('snapshot')
  @Permissions(Permission.VIEW_RESULTS)
  @ApiOperation({ summary: 'Full academic snapshot: CGPA, standing, semesters' })
  studentSnapshot(@Param('studentProfileId', ParseUUIDPipe) studentProfileId: string) {
    return this.exams.computeAssessmentSnapshot(studentProfileId);
  }

  @Get('graduation')
  @Permissions(Permission.VIEW_RESULTS)
  @ApiOperation({ summary: 'Graduation eligibility check' })
  studentGraduation(@Param('studentProfileId', ParseUUIDPipe) studentProfileId: string) {
    return this.exams.graduationEligibility(studentProfileId);
  }
}
