import { Module } from '@nestjs/common';
import { ReportsController } from './reports.controller';
import { ReportsService } from './reports.service';
import { ReportsExportService } from './reports-export.service';
import { AcademicReportsController } from './academic-reports.controller';
import { AcademicReportsService } from './academic-reports.service';
import { StudentsModule } from '../students/students.module';

@Module({
  imports: [StudentsModule],
  controllers: [ReportsController, AcademicReportsController],
  providers: [ReportsService, ReportsExportService, AcademicReportsService],
  exports: [ReportsService],
})
export class ReportsModule {}
