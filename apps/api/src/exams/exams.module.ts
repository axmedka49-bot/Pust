import { Module } from '@nestjs/common';
import { ExamsController } from './exams.controller';
import { ExamsService } from './exams.service';
import { ExamTemplatesController } from './exam-templates.controller';
import { ExamTemplatesService } from './exam-templates.service';
import { SheetsController } from './sheets.controller';
import { SheetsService } from './sheets.service';
import { ResultChangesService } from './result-changes.service';
import { AuditModule } from '../audit/audit.module';

@Module({
  imports: [AuditModule],
  controllers: [SheetsController, ExamTemplatesController, ExamsController],
  providers: [ExamsService, ExamTemplatesService, SheetsService, ResultChangesService],
  exports: [ExamsService],
})
export class ExamsModule {}