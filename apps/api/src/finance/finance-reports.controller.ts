import { Controller, Get, Param, ParseUUIDPipe, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Permission } from '@university-erp/shared';
import { Permissions } from '../common/decorators/permissions.decorator';
import { CollectionGroup, FinanceReportsService } from './finance-reports.service';

const GROUPS: CollectionGroup[] = ['day', 'cashier', 'method', 'program', 'batch', 'semester'];

@ApiTags('finance')
@ApiBearerAuth()
@Controller('finance/report')
export class FinanceReportsController {
  constructor(private readonly reports: FinanceReportsService) {}

  @Get('outstanding')
  @Permissions(Permission.MANAGE_FINANCE)
  @ApiOperation({ summary: 'Students who still owe money' })
  outstanding(
    @Query('programId') programId?: string,
    @Query('batchId') batchId?: string,
    @Query('semesterId') semesterId?: string,
    @Query('overdueOnly') overdueOnly?: string,
    @Query('search') search?: string,
  ) {
    return this.reports.outstanding({ programId, batchId, semesterId, search, overdueOnly: overdueOnly === 'true' });
  }

  @Get('collections')
  @Permissions(Permission.MANAGE_FINANCE)
  @ApiOperation({ summary: 'Money received by day, cashier, method, program, batch or semester' })
  collections(
    @Query('groupBy') groupBy?: string,
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('programId') programId?: string,
    @Query('batchId') batchId?: string,
    @Query('semesterId') semesterId?: string,
  ) {
    const g = GROUPS.includes(groupBy as CollectionGroup) ? (groupBy as CollectionGroup) : 'day';
    return this.reports.collections({ groupBy: g, from, to, programId, batchId, semesterId });
  }

  @Get('aid')
  @Permissions(Permission.MANAGE_FINANCE)
  @ApiOperation({ summary: 'Scholarship, discount, sponsored and exempted students' })
  aid(@Query('programId') programId?: string, @Query('batchId') batchId?: string, @Query('semesterId') semesterId?: string) {
    return this.reports.aid({ programId, batchId, semesterId });
  }

  @Get('statement/:studentProfileId')
  @Permissions(Permission.MANAGE_FINANCE)
  @ApiOperation({ summary: 'A student statement: charges, payments and running balance' })
  statement(@Param('studentProfileId', ParseUUIDPipe) id: string) {
    return this.reports.statement(id);
  }
}
