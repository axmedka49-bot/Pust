import { Controller, Get, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ConflictDraft, ConflictsService } from './conflicts.service';

@ApiTags('timetable')
@ApiBearerAuth()
@Controller('timetable/conflicts')
export class ConflictsController {
  constructor(private readonly conflicts: ConflictsService) {}

  @Get()
  @ApiOperation({ summary: 'Detect scheduling conflicts (room / lecturer / student)' })
  detect(@Query('semesterId') semesterId?: string): Promise<{ count: number; conflicts: ConflictDraft[] }> {
    return this.conflicts.detectForSemester(semesterId);
  }
}