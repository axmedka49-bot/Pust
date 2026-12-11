import { Controller, Get, Param, ParseUUIDPipe } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Permission } from '@university-erp/shared';
import { Permissions } from '../common/decorators/permissions.decorator';
import { ExamsService } from './exams.service';
import { AccessControlService } from '../authorization/access-control.service';
import { CurrentUser } from '../common/decorators/current-user.decorator';

/** A student's results for staff. Marks are entered and approved through the mark sheets. */
@ApiTags('exams')
@ApiBearerAuth()
@Controller('exams/students/:studentProfileId')
export class ExamsController {
  constructor(
    private readonly exams: ExamsService,
    private readonly access: AccessControlService,
  ) {}

  @Get('snapshot')
  @Permissions(Permission.VIEW_RESULTS)
  @ApiOperation({ summary: 'Full academic snapshot: CGPA, standing, semesters' })
  async studentSnapshot(
    @Param('studentProfileId', ParseUUIDPipe) studentProfileId: string,
    @CurrentUser('id') userId: string,
  ) {
    await this.access.assertStudent(userId, studentProfileId);
    return this.exams.computeAssessmentSnapshot(studentProfileId);
  }

  @Get('graduation')
  @Permissions(Permission.VIEW_RESULTS)
  @ApiOperation({ summary: 'Graduation eligibility check' })
  async studentGraduation(
    @Param('studentProfileId', ParseUUIDPipe) studentProfileId: string,
    @CurrentUser('id') userId: string,
  ) {
    await this.access.assertStudent(userId, studentProfileId);
    return this.exams.graduationEligibility(studentProfileId);
  }
}
