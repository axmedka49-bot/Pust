import { Module } from '@nestjs/common';
import { FinanceController } from './finance.controller';
import { FinanceService } from './finance.service';
import { ClearanceController } from './clearance.controller';
import { ClearanceService } from './clearance.service';
import { FinanceReportsController } from './finance-reports.controller';
import { FinanceReportsService } from './finance-reports.service';

@Module({
  controllers: [FinanceController, ClearanceController, FinanceReportsController],
  providers: [FinanceService, ClearanceService, FinanceReportsService],
  exports: [FinanceService, ClearanceService, FinanceReportsService],
})
export class FinanceModule {}
