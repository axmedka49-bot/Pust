import { Body, Controller, Get, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Permission } from '@university-erp/shared';
import { Permissions } from '../common/decorators/permissions.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { AssignBatchDto, ChangeShiftDto, MoveSemesterDto } from './movements.dto';
import { MovementsService } from './movements.service';

@ApiTags('academics/movements')
@ApiBearerAuth()
@Controller('academics/movements')
@Permissions(Permission.MANAGE_ACADEMIC)
export class MovementsController {
  constructor(private readonly movements: MovementsService) {}

  @Get('students')
  @ApiOperation({ summary: 'Active students with their batch, shift and current semester' })
  students(
    @Query('search') search?: string,
    @Query('programId') programId?: string,
    @Query('batchId') batchId?: string,
    @Query('shiftId') shiftId?: string,
    @Query('page') page?: string,
  ) {
    return this.movements.students({ search, programId, batchId, shiftId, page: Number(page) || 1 });
  }

  @Get()
  @ApiOperation({ summary: 'Most recent shift, batch and semester changes' })
  history() {
    return this.movements.history();
  }

  @Post('shift')
  @ApiOperation({ summary: 'Move students to another shift' })
  changeShift(@Body() dto: ChangeShiftDto, @CurrentUser('id') actorId: string) {
    return this.movements.changeShift(dto, actorId);
  }

  @Post('batch')
  @ApiOperation({ summary: 'Assign students to a batch' })
  assignBatch(@Body() dto: AssignBatchDto, @CurrentUser('id') actorId: string) {
    return this.movements.assignBatch(dto, actorId);
  }

  @Post('semester')
  @ApiOperation({ summary: 'Move selected students to another semester' })
  moveSemester(@Body() dto: MoveSemesterDto, @CurrentUser('id') actorId: string) {
    return this.movements.moveSemester(dto, actorId);
  }
}
