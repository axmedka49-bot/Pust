import { Module } from '@nestjs/common';
import { existsSync, mkdirSync } from 'fs';
import { AdmissionsService } from './admissions.service';
import { AdmissionsController } from './admissions.controller';
import { EnrollmentService } from './enrollment.service';
import { EnrollmentController } from './enrollment.controller';
import { AcademicHistoryService } from './academic-history.service';
import { AcademicHistoryController } from './academic-history.controller';
import { GraduationService } from './graduation.service';
import { GraduationController } from './graduation.controller';
import { StudentRegistrationService } from './student-registration.service';
import { StudentRegistrationController } from './student-registration.controller';
import { AcademicsModule } from '../academics/academics.module';
import { AuditModule } from '../audit/audit.module';
import { CampusesModule } from '../campuses/campuses.module';
import { StudentsModule } from '../students/students.module';
import { STUDENT_UPLOADS_DIR } from '../students/student-documents.controller';

if (!existsSync(STUDENT_UPLOADS_DIR)) {
  mkdirSync(STUDENT_UPLOADS_DIR, { recursive: true });
}

@Module({
  imports: [AcademicsModule, AuditModule, CampusesModule, StudentsModule],
  controllers: [
    AdmissionsController,
    EnrollmentController,
    AcademicHistoryController,
    GraduationController,
    StudentRegistrationController,
  ],
  providers: [
    AdmissionsService,
    EnrollmentService,
    AcademicHistoryService,
    GraduationService,
    StudentRegistrationService,
  ],
})
export class RegistrarModule {}