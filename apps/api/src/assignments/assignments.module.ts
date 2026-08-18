import { Module } from '@nestjs/common';
import { existsSync, mkdirSync } from 'fs';
import { AssignmentsService } from './assignments.service';
import { AssignmentsController } from './assignments.controller';
import { AssignmentUploadsController, AssignmentStreamController } from './assignments-upload.controller';
import { UPLOADS_DIR } from './assignments-upload.controller';
import { AuditModule } from '../audit/audit.module';

if (!existsSync(UPLOADS_DIR)) {
  mkdirSync(UPLOADS_DIR, { recursive: true });
}

@Module({
  imports: [AuditModule],
  controllers: [AssignmentsController, AssignmentUploadsController, AssignmentStreamController],
  providers: [AssignmentsService],
  exports: [AssignmentsService],
})
export class AssignmentsModule {}