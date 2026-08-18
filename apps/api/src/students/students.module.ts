import { Module } from '@nestjs/common';
import { existsSync, mkdirSync } from 'fs';
import { StudentsService } from './students.service';
import { StudentsController } from './students.controller';
import { StudentPortalService } from './student-portal.service';
import { StudentPortalController } from './student-portal.controller';
import { StudentStandingService } from './student-standing.service';
import { StudentDocumentsController, StudentDocumentStreamController, STUDENT_UPLOADS_DIR } from './student-documents.controller';
import { AuditModule } from '../audit/audit.module';
import { FinanceModule } from '../finance/finance.module';

if (!existsSync(STUDENT_UPLOADS_DIR)) {
  mkdirSync(STUDENT_UPLOADS_DIR, { recursive: true });
}

@Module({
  imports: [AuditModule, FinanceModule],
  controllers: [StudentsController, StudentPortalController, StudentDocumentsController, StudentDocumentStreamController],
  providers: [StudentsService, StudentPortalService, StudentStandingService],
  exports: [StudentStandingService],
})
export class StudentsModule {}