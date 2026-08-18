import { Module } from '@nestjs/common';
import { ExamsController } from './exams.controller';
import { ExamsService } from './exams.service';
import { ExamTemplatesController } from './exam-templates.controller';
import { ExamTemplatesService } from './exam-templates.service';
import { AuditModule } from '../audit/audit.module';

@Module({
  imports: [AuditModule],
  controllers: [ExamTemplatesController, ExamsController],
  providers: [ExamsService, ExamTemplatesService],
  exports: [ExamsService],
})
export class ExamsModule {}