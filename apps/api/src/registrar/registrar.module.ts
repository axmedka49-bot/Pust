import { Module } from '@nestjs/common';
import { existsSync, mkdirSync } from 'fs';
import { AdmissionsService } from './admissions.service';
import { AdmissionsController } from './admissions.controller';
import { AcademicHistoryService } from './academic-history.service';
import { AcademicHistoryController } from './academic-history.controller';
import { GraduationService } from './graduation.service';
import { GraduationController } from './graduation.controller';
import { StudentRegistrationService } from './student-registration.service';
import { StudentRegistrationController } from './student-registration.controller';
import { AcademicsModule } from '../academics/academics.module';
import { AuditModule } from '../audit/audit.module';
import { CampusesModule } from '../campuses/campuses.module';
import { FinanceModule } from '../finance/finance.module';
import { StudentsModule } from '../students/students.module';
import { StudentImportService } from './student-import.service';
import { StudentImportController } from './student-import.controller';
import { STUDENT_UPLOADS_DIR } from '../students/student-documents.controller';

if (!existsSync(STUDENT_UPLOADS_DIR)) {
  mkdirSync(STUDENT_UPLOADS_DIR, { recursive: true });
}

@Module({
  imports: [AcademicsModule, AuditModule, CampusesModule, FinanceModule, StudentsModule],
  controllers: [
    AdmissionsController,
    AcademicHistoryController,
    GraduationController,
    StudentRegistrationController,
    StudentImportController,
  ],
  providers: [
    AdmissionsService,
    AcademicHistoryService,
    GraduationService,
    StudentRegistrationService,
    StudentImportService,
  ],
})
export class RegistrarModule {}