import { Module } from '@nestjs/common';
import { AcademicsService } from './academics.service';
import { AcademicOperationsService } from './academic-operations.service';
import { RegistrationController } from './registration.controller';
import { GraduationAuditController } from './graduation.controller';
import { SemesterTransitionsController } from './semester-transitions.controller';
import { SemesterTransitionsService } from './semester-transitions.service';
import { SemesterEnrollmentController } from './semester-enrollment.controller';
import { SemesterEnrollmentService } from './semester-enrollment.service';
import { MovementsController } from './movements.controller';
import { FinanceModule } from '../finance/finance.module';
import { MovementsService } from './movements.service';
import { OverviewController } from './overview.controller';
import { OverviewService } from './overview.service';
import { CalendarService } from './calendar.service';
import { BatchesController } from './batches.controller';
import { BatchesService } from './batches.service';
import { CurriculumController, CourseRelationsController } from './curriculum.controller';
import { CurriculumService } from './curriculum.service';
import { SemesterRegistrationController } from './semester-registration.controller';
import { SemesterRegistrationService } from './semester-registration.service';
import { ProgressionController, GradingController } from './progression.controller';
import { ProgressionService } from './progression.service';
import { CarryoverController } from './carryover.controller';
import { CarryoverService } from './carryover.service';
import { buildEntityControllers } from './entity.controller';
import { ClassesController } from './classes.controller';
import { ClassesService } from './classes.service';
import { AuditModule } from '../audit/audit.module';

const ENTITY_PATHS = [
  'faculties',
  'departments',
  'programs',
  'categories',
  'courses',
  'academic-years',
  'semesters',
  'curricula',
  'academic-levels',
  'calendar-events',
  'course-assignments',
  'shifts',
  'batches',
  'batch-sections',
];

const ENTITY_CONTROLLERS = buildEntityControllers(ENTITY_PATHS);

@Module({
  imports: [AuditModule, FinanceModule],
  controllers: [
    ...ENTITY_CONTROLLERS,
    RegistrationController,
    GraduationAuditController,
    SemesterTransitionsController,
    SemesterEnrollmentController,
    MovementsController,
    OverviewController,
    BatchesController,
    CurriculumController,
    CourseRelationsController,
    SemesterRegistrationController,
    ProgressionController,
    GradingController,
    CarryoverController,
    ClassesController,
  ],
  providers: [AcademicsService, AcademicOperationsService, SemesterTransitionsService, SemesterEnrollmentService, MovementsService, OverviewService, CalendarService, BatchesService, CurriculumService, SemesterRegistrationService, ProgressionService, CarryoverService, ClassesService],
  exports: [AcademicOperationsService, SemesterEnrollmentService, MovementsService],
})
export class AcademicsModule {}