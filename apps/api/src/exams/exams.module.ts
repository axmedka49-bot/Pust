import { Module } from '@nestjs/common';
import { ExamsController } from './exams.controller';
import { ExamsService } from './exams.service';
import { SheetsController } from './sheets.controller';
import { SheetsService } from './sheets.service';
import { AssessmentTypesController } from './assessment-types.controller';
import { AssessmentTypesService } from './assessment-types.service';
import { ResultChangesService } from './result-changes.service';
import { AuditModule } from '../audit/audit.module';

@Module({
  imports: [AuditModule],
  controllers: [SheetsController, ExamsController, AssessmentTypesController],
  providers: [ExamsService, SheetsService, ResultChangesService, AssessmentTypesService],
  exports: [ExamsService],
})
export class ExamsModule {}