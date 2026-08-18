import { Module } from '@nestjs/common';
import { AcademicsService } from './academics.service';
import { AcademicOperationsService } from './academic-operations.service';
import { RegistrationController } from './registration.controller';
import { GraduationAuditController } from './graduation.controller';
import { SemesterTransitionsController } from './semester-transitions.controller';
import { SemesterTransitionsService } from './semester-transitions.service';
import { SemesterEnrollmentController } from './semester-enrollment.controller';
import { SemesterEnrollmentService } from './semester-enrollment.service';
import { buildEntityControllers } from './entity.controller';
import { AuditModule } from '../audit/audit.module';

const ENTITY_PATHS = [
  'faculties',
  'departments',
  'programs',
  'categories',
  'courses',
  'academic-years',
  'semesters',
  'program-courses',
  'course-assignments',
];

const ENTITY_CONTROLLERS = buildEntityControllers(ENTITY_PATHS);

@Module({
  imports: [AuditModule],
  controllers: [
    ...ENTITY_CONTROLLERS,
    RegistrationController,
    GraduationAuditController,
    SemesterTransitionsController,
    SemesterEnrollmentController,
  ],
  providers: [AcademicsService, AcademicOperationsService, SemesterTransitionsService, SemesterEnrollmentService],
  exports: [AcademicOperationsService, SemesterEnrollmentService],
})
export class AcademicsModule {}