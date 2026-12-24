import { Module } from '@nestjs/common';
import { LecturerPortalController } from './lecturer-portal.controller';
import { LecturerPortalService } from './lecturer-portal.service';
import { AuditModule } from '../audit/audit.module';
import { FinanceModule } from '../finance/finance.module';

@Module({
  imports: [AuditModule, FinanceModule],
  controllers: [LecturerPortalController],
  providers: [LecturerPortalService],
})
export class LecturersModule {}