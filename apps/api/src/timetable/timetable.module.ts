import { Module } from '@nestjs/common';
import { RoomsService } from './rooms.service';
import { RoomsController } from './rooms.controller';
import { AvailabilityService } from './availability.service';
import { AvailabilityController } from './availability.controller';
import { SlotsService } from './slots.service';
import { SlotsController } from './slots.controller';
import { TimetableViewService } from './timetable.service';
import { TimetableViewController } from './timetable.controller';
import { ConflictsService } from './conflicts.service';
import { ConflictsController } from './conflicts.controller';
import { TimetablePdfService } from './timetable-pdf.service';
import { TimetablePdfController } from './timetable-pdf.controller';
import { AuditModule } from '../audit/audit.module';

@Module({
  imports: [AuditModule],
  controllers: [
    RoomsController,
    AvailabilityController,
    SlotsController,
    TimetableViewController,
    ConflictsController,
    TimetablePdfController,
  ],
  providers: [RoomsService, AvailabilityService, SlotsService, TimetableViewService, ConflictsService, TimetablePdfService],
})
export class TimetableModule {}