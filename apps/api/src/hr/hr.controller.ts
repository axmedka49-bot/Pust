import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Permission } from '@university-erp/shared';
import { HrService } from './hr.service';
import { FinanceService } from '../finance/finance.service';
import { Permissions } from '../common/decorators/permissions.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import {
  CreateApplicationDto,
  CreateContractDto,
  CreateHrEmployeeDto,
  CreateJobDto,
  CreateLeaveDto,
  CreatePerformanceDto,
  RejectLeaveDto,
  SetLeaveBalanceDto,
  UpdateApplicationDto,
  UpdateContractDto,
  UpdateHrEmployeeDto,
  UpdateJobDto,
  UpdatePerformanceDto,
} from './dto/hr.dto';
import {
  CreatePayrollRunDto,
  PayrollItemDto,
  UpdatePayrollRunDto,
} from '../finance/dto/finance.dto';

@ApiTags('hr')
@ApiBearerAuth()
@Controller('hr')
export class HrController {
  constructor(
    private readonly hr: HrService,
    private readonly finance: FinanceService,
  ) {}

  // -------------------------------------------------------------- Employees

  @Get('employees')
  @Permissions(Permission.MANAGE_HR)
  @ApiOperation({ summary: 'List employees (searchable, filterable)' })
  listEmployees(
    @Query('search') search?: string,
    @Query('department') department?: string,
    @Query('employmentType') employmentType?: string,
    @Query('active') active?: string,
  ) {
    return this.hr.listEmployees({ search, department, employmentType, active });
  }

  @Get('employees/:id')
  @Permissions(Permission.MANAGE_HR)
  @ApiOperation({ summary: 'Get employee detail with contracts, leave and reviews' })
  getEmployee(@Param('id') id: string) {
    return this.hr.getEmployee(id);
  }

  @Post('employees')
  @Permissions(Permission.MANAGE_HR)
  @ApiOperation({ summary: 'Create an employee' })
  createEmployee(@Body() dto: CreateHrEmployeeDto, @CurrentUser('id') actorId: string) {
    return this.hr.createEmployee(dto, actorId);
  }

  @Patch('employees/:id')
  @Permissions(Permission.MANAGE_HR)
  @ApiOperation({ summary: 'Update an employee' })
  updateEmployee(
    @Param('id') id: string,
    @Body() dto: UpdateHrEmployeeDto,
    @CurrentUser('id') actorId: string,
  ) {
    return this.hr.updateEmployee(id, dto, actorId);
  }

  // -------------------------------------------------------------- Contracts

  @Get('contracts')
  @Permissions(Permission.MANAGE_HR)
  @ApiOperation({ summary: 'List contracts (filter by employee or status)' })
  listContracts(
    @Query('employeeId') employeeId?: string,
    @Query('status') status?: string,
  ) {
    return this.hr.listContracts({ employeeId, status });
  }

  @Post('contracts')
  @Permissions(Permission.MANAGE_HR)
  @ApiOperation({ summary: 'Create a contract' })
  createContract(@Body() dto: CreateContractDto, @CurrentUser('id') actorId: string) {
    return this.hr.createContract(dto, actorId);
  }

  @Patch('contracts/:id')
  @Permissions(Permission.MANAGE_HR)
  @ApiOperation({ summary: 'Update a contract' })
  updateContract(
    @Param('id') id: string,
    @Body() dto: UpdateContractDto,
    @CurrentUser('id') actorId: string,
  ) {
    return this.hr.updateContract(id, dto, actorId);
  }

  @Post('contracts/:id/activate')
  @Permissions(Permission.MANAGE_HR)
  @ApiOperation({ summary: 'Activate a contract' })
  activateContract(@Param('id') id: string, @CurrentUser('id') actorId: string) {
    return this.hr.activateContract(id, actorId);
  }

  @Post('contracts/:id/terminate')
  @Permissions(Permission.MANAGE_HR)
  @ApiOperation({ summary: 'Terminate a contract' })
  terminateContract(@Param('id') id: string, @CurrentUser('id') actorId: string) {
    return this.hr.terminateContract(id, actorId);
  }

  // ------------------------------------------------------------------ Leave

  @Get('leave')
  @Permissions(Permission.MANAGE_HR)
  @ApiOperation({ summary: 'List leave requests (paginated, filterable)' })
  listLeave(
    @Query('employeeId') employeeId?: string,
    @Query('status') status?: string,
    @Query('type') type?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.hr.listLeave({
      employeeId,
      status,
      type,
      page: page ? Number(page) : undefined,
      limit: limit ? Number(limit) : undefined,
    });
  }

  @Post('leave')
  @Permissions(Permission.MANAGE_HR)
  @ApiOperation({ summary: 'Request leave for an employee' })
  createLeave(@Body() dto: CreateLeaveDto, @CurrentUser('id') actorId: string) {
    return this.hr.createLeaveRequest(dto, actorId);
  }

  @Post('leave/:id/approve')
  @Permissions(Permission.MANAGE_HR)
  @ApiOperation({ summary: 'Approve a leave request (updates balance used)' })
  approveLeave(@Param('id') id: string, @CurrentUser('id') actorId: string) {
    return this.hr.approveLeave(id, actorId);
  }

  @Post('leave/:id/reject')
  @Permissions(Permission.MANAGE_HR)
  @ApiOperation({ summary: 'Reject a leave request' })
  rejectLeave(
    @Param('id') id: string,
    @Body() dto: RejectLeaveDto,
    @CurrentUser('id') actorId: string,
  ) {
    return this.hr.rejectLeave(id, dto, actorId);
  }

  @Post('leave/:id/cancel')
  @Permissions(Permission.MANAGE_HR)
  @ApiOperation({ summary: 'Cancel a pending leave request' })
  cancelLeave(@Param('id') id: string, @CurrentUser('id') actorId: string) {
    return this.hr.cancelLeave(id, actorId);
  }

  @Get('leave/balances')
  @Permissions(Permission.MANAGE_HR)
  @ApiOperation({ summary: 'List leave balances (filter by employee/year)' })
  listLeaveBalances(
    @Query('employeeId') employeeId?: string,
    @Query('year') year?: string,
  ) {
    return this.hr.listLeaveBalances({ employeeId, year });
  }

  @Post('leave/balances')
  @Permissions(Permission.MANAGE_HR)
  @ApiOperation({ summary: 'Set leave entitlement/used for an employee + year + type' })
  setLeaveBalance(@Body() dto: SetLeaveBalanceDto, @CurrentUser('id') actorId: string) {
    return this.hr.setLeaveBalance(dto, actorId);
  }

  // ------------------------------------------------------------ Performance

  @Get('performance')
  @Permissions(Permission.MANAGE_HR)
  @ApiOperation({ summary: 'List performance reviews' })
  listPerformance(
    @Query('employeeId') employeeId?: string,
    @Query('status') status?: string,
  ) {
    return this.hr.listPerformance({ employeeId, status });
  }

  @Post('performance')
  @Permissions(Permission.MANAGE_HR)
  @ApiOperation({ summary: 'Create a performance review' })
  createPerformance(@Body() dto: CreatePerformanceDto, @CurrentUser('id') actorId: string) {
    return this.hr.createPerformance(dto, actorId);
  }

  @Patch('performance/:id')
  @Permissions(Permission.MANAGE_HR)
  @ApiOperation({ summary: 'Update a performance review' })
  updatePerformance(
    @Param('id') id: string,
    @Body() dto: UpdatePerformanceDto,
    @CurrentUser('id') actorId: string,
  ) {
    return this.hr.updatePerformance(id, dto, actorId);
  }

  @Post('performance/:id/submit')
  @Permissions(Permission.MANAGE_HR)
  @ApiOperation({ summary: 'Submit a draft performance review' })
  submitPerformance(@Param('id') id: string, @CurrentUser('id') actorId: string) {
    return this.hr.submitPerformance(id, actorId);
  }

  @Post('performance/:id/approve')
  @Permissions(Permission.MANAGE_HR)
  @ApiOperation({ summary: 'Approve a submitted performance review' })
  approvePerformance(@Param('id') id: string, @CurrentUser('id') actorId: string) {
    return this.hr.approvePerformance(id, actorId);
  }

  // --------------------------------------------------------------- Recruitment

  @Get('jobs')
  @Permissions(Permission.MANAGE_HR)
  @ApiOperation({ summary: 'List job postings' })
  listJobs(@Query('status') status?: string, @Query('search') search?: string) {
    return this.hr.listJobs({ status, search });
  }

  @Get('jobs/:id')
  @Permissions(Permission.MANAGE_HR)
  @ApiOperation({ summary: 'Get job posting with applications' })
  getJob(@Param('id') id: string) {
    return this.hr.getJob(id);
  }

  @Post('jobs')
  @Permissions(Permission.MANAGE_HR)
  @ApiOperation({ summary: 'Create a job posting' })
  createJob(@Body() dto: CreateJobDto, @CurrentUser('id') actorId: string) {
    return this.hr.createJob(dto, actorId);
  }

  @Patch('jobs/:id')
  @Permissions(Permission.MANAGE_HR)
  @ApiOperation({ summary: 'Update a job posting' })
  updateJob(
    @Param('id') id: string,
    @Body() dto: UpdateJobDto,
    @CurrentUser('id') actorId: string,
  ) {
    return this.hr.updateJob(id, dto, actorId);
  }

  @Post('jobs/:id/publish')
  @Permissions(Permission.MANAGE_HR)
  @ApiOperation({ summary: 'Publish a job posting' })
  publishJob(@Param('id') id: string, @CurrentUser('id') actorId: string) {
    return this.hr.publishJob(id, actorId);
  }

  @Post('jobs/:id/close')
  @Permissions(Permission.MANAGE_HR)
  @ApiOperation({ summary: 'Close a job posting' })
  closeJob(@Param('id') id: string, @CurrentUser('id') actorId: string) {
    return this.hr.closeJob(id, actorId);
  }

  @Get('applications')
  @Permissions(Permission.MANAGE_HR)
  @ApiOperation({ summary: 'List job applications' })
  listApplications(
    @Query('jobPostingId') jobPostingId?: string,
    @Query('status') status?: string,
  ) {
    return this.hr.listApplications({ jobPostingId, status });
  }

  @Post('jobs/:id/applications')
  @Permissions(Permission.MANAGE_HR)
  @ApiOperation({ summary: 'Record a job application' })
  createApplication(
    @Param('id') id: string,
    @Body() dto: CreateApplicationDto,
    @CurrentUser('id') actorId: string,
  ) {
    return this.hr.createApplication(id, dto, actorId);
  }

  @Patch('applications/:id')
  @Permissions(Permission.MANAGE_HR)
  @ApiOperation({ summary: 'Update application status or notes' })
  updateApplication(
    @Param('id') id: string,
    @Body() dto: UpdateApplicationDto,
    @CurrentUser('id') actorId: string,
  ) {
    return this.hr.updateApplicationStatus(id, dto, actorId);
  }

  // ----------------------------------------------------------------- Payroll

  @Get('payroll')
  @Permissions(Permission.MANAGE_PAYROLL)
  @ApiOperation({ summary: 'List payroll runs' })
  listPayrollRuns() {
    return this.finance.listPayrollRuns();
  }

  @Post('payroll')
  @Permissions(Permission.MANAGE_PAYROLL)
  @ApiOperation({ summary: 'Create a payroll run for all active employees' })
  createPayrollRun(@Body() dto: CreatePayrollRunDto, @CurrentUser('id') actorId: string) {
    return this.finance.createPayrollRun(dto, actorId);
  }

  @Get('payroll/:id')
  @Permissions(Permission.MANAGE_PAYROLL)
  @ApiOperation({ summary: 'Get a payroll run with its items' })
  getPayrollRun(@Param('id') id: string) {
    return this.finance.getPayrollRun(id);
  }

  @Patch('payroll/:id')
  @Permissions(Permission.MANAGE_PAYROLL)
  @ApiOperation({ summary: 'Update a payroll run (title/period/status)' })
  updatePayrollRun(
    @Param('id') id: string,
    @Body() dto: UpdatePayrollRunDto,
    @CurrentUser('id') actorId: string,
  ) {
    return this.finance.updatePayrollRun(id, dto, actorId);
  }

  @Post('payroll/:id/process')
  @Permissions(Permission.MANAGE_PAYROLL)
  @ApiOperation({ summary: 'Process a draft payroll run (compute totals)' })
  processPayrollRun(@Param('id') id: string, @CurrentUser('id') actorId: string) {
    return this.finance.processPayrollRun(id, actorId);
  }

  @Post('payroll/:id/pay')
  @Permissions(Permission.MANAGE_PAYROLL)
  @ApiOperation({ summary: 'Mark a processed payroll run as paid' })
  payPayrollRun(@Param('id') id: string, @CurrentUser('id') actorId: string) {
    return this.finance.payPayrollRun(id, actorId);
  }

  @Post('payroll/:id/cancel')
  @Permissions(Permission.MANAGE_PAYROLL)
  @ApiOperation({ summary: 'Cancel a payroll run' })
  cancelPayrollRun(@Param('id') id: string, @CurrentUser('id') actorId: string) {
    return this.finance.cancelPayrollRun(id, actorId);
  }

  @Patch('payroll/:id/items/:itemId')
  @Permissions(Permission.MANAGE_PAYROLL)
  @ApiOperation({ summary: 'Adjust a payroll item (basic/allowances/deductions)' })
  updatePayrollItem(
    @Param('id') id: string,
    @Param('itemId') itemId: string,
    @Body() dto: PayrollItemDto,
  ) {
    return this.finance.updatePayrollItem(id, itemId, dto);
  }
}
