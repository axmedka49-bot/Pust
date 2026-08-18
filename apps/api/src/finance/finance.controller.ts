import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Res,
} from '@nestjs/common';
import { Response } from 'express';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Permission } from '@university-erp/shared';
import { FinanceService } from './finance.service';
import { Permissions } from '../common/decorators/permissions.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import {
  BulkBillDto,
  CreateAwardDto,
  CreateDiscountDto,
  CreateEmployeeDto,
  CreateExpenseDto,
  CreateFeeStructureDto,
  CreateInvoiceDto,
  CreatePayrollRunDto,
  CreateScholarshipDto,
  CreateTuitionDto,
  PayrollItemDto,
  RecordPaymentDto,
  UpdateDiscountDto,
  UpdateEmployeeDto,
  UpdateExpenseDto,
  UpdateFeeStructureDto,
  UpdateInvoiceDto,
  UpdatePayrollRunDto,
  UpdateScholarshipDto,
} from './dto/finance.dto';

@ApiTags('finance')
@ApiBearerAuth()
@Controller('finance')
export class FinanceController {
  constructor(private readonly finance: FinanceService) {}

  // --------------------------------------------------------------- Dashboard

  @Get('summary')
  @Permissions(Permission.MANAGE_FINANCE)
  @ApiOperation({ summary: 'Finance overview: totals and recent payments' })
  summary() {
    return this.finance.summary();
  }

  // ----------------------------------------------------------------- Invoices

  @Get('invoices')
  @Permissions(Permission.MANAGE_FINANCE)
  @ApiOperation({ summary: 'List invoices (paginated, searchable)' })
  listInvoices(
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Query('search') search?: string,
    @Query('status') status?: string,
    @Query('feeType') feeType?: string,
    @Query('studentProfileId') studentProfileId?: string,
  ) {
    return this.finance.listInvoices({
      page: page ? Number(page) : undefined,
      limit: limit ? Number(limit) : undefined,
      search,
      status,
      feeType,
      studentProfileId,
    });
  }

  @Post('invoices')
  @Permissions(Permission.MANAGE_FINANCE)
  @ApiOperation({ summary: 'Create an invoice for a student' })
  createInvoice(@Body() dto: CreateInvoiceDto, @CurrentUser('id') actorId: string) {
    return this.finance.createInvoice(dto, actorId);
  }

  @Get('invoices/:id')
  @Permissions(Permission.MANAGE_FINANCE)
  @ApiOperation({ summary: 'Get invoice detail with payments' })
  getInvoice(@Param('id') id: string) {
    return this.finance.getInvoice(id);
  }

  @Patch('invoices/:id')
  @Permissions(Permission.MANAGE_FINANCE)
  @ApiOperation({ summary: 'Update an invoice (not paid/cancelled)' })
  updateInvoice(
    @Param('id') id: string,
    @Body() dto: UpdateInvoiceDto,
    @CurrentUser('id') actorId: string,
  ) {
    return this.finance.updateInvoice(id, dto, actorId);
  }

  @Post('invoices/:id/payments')
  @Permissions(Permission.MANAGE_FINANCE)
  @ApiOperation({ summary: 'Record a payment against an invoice' })
  recordPayment(
    @Param('id') id: string,
    @Body() dto: RecordPaymentDto,
    @CurrentUser('id') actorId: string,
  ) {
    return this.finance.recordPayment(id, dto, actorId);
  }

  @Get('payments')
  @Permissions(Permission.MANAGE_FINANCE)
  @ApiOperation({ summary: 'List all payments (paginated, searchable)' })
  listPayments(
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Query('method') method?: string,
    @Query('search') search?: string,
  ) {
    return this.finance.listPayments({
      page: page ? Number(page) : undefined,
      limit: limit ? Number(limit) : undefined,
      method,
      search,
    });
  }

  @Get('payments/:paymentId/receipt')
  @Permissions(Permission.MANAGE_FINANCE)
  @ApiOperation({ summary: 'Download PDF receipt for a payment' })
  async receipt(
    @Param('paymentId', ParseUUIDPipe) paymentId: string,
    @Res() res: Response,
  ) {
    const buffer = await this.finance.generateReceiptBuffer(paymentId);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="receipt-${paymentId.slice(-6)}.pdf"`);
    res.send(buffer);
  }

  @Post('invoices/:id/cancel')
  @Permissions(Permission.MANAGE_FINANCE)
  @ApiOperation({ summary: 'Cancel an invoice (not paid)' })
  cancelInvoice(@Param('id') id: string, @CurrentUser('id') actorId: string) {
    return this.finance.cancelInvoice(id, actorId);
  }

  // ------------------------------------------------------------- Fee structure

  @Get('fee-structures')
  @Permissions(Permission.MANAGE_FINANCE)
  @ApiOperation({ summary: 'List fee structures (searchable, filterable)' })
  listFeeStructures(
    @Query('type') type?: string,
    @Query('active') active?: string,
    @Query('search') search?: string,
  ) {
    return this.finance.listFeeStructures({ type, active, search });
  }

  @Post('fee-structures')
  @Permissions(Permission.MANAGE_FINANCE)
  @ApiOperation({ summary: 'Create a fee structure template' })
  createFeeStructure(@Body() dto: CreateFeeStructureDto, @CurrentUser('id') actorId: string) {
    return this.finance.createFeeStructure(dto, actorId);
  }

  @Patch('fee-structures/:id')
  @Permissions(Permission.MANAGE_FINANCE)
  @ApiOperation({ summary: 'Update a fee structure' })
  updateFeeStructure(
    @Param('id') id: string,
    @Body() dto: UpdateFeeStructureDto,
    @CurrentUser('id') actorId: string,
  ) {
    return this.finance.updateFeeStructure(id, dto, actorId);
  }

  // ------------------------------------------------------------------ Tuition

  @Get('tuitions')
  @Permissions(Permission.MANAGE_FINANCE)
  @ApiOperation({ summary: 'List student tuition charges' })
  listTuitions(
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Query('search') search?: string,
    @Query('status') status?: string,
    @Query('semesterId') semesterId?: string,
  ) {
    return this.finance.listTuitions({
      page: page ? Number(page) : undefined,
      limit: limit ? Number(limit) : undefined,
      search,
      status,
      semesterId,
    });
  }

  @Post('tuitions')
  @Permissions(Permission.MANAGE_FINANCE)
  @ApiOperation({ summary: 'Bill a student for tuition (discounts/scholarships applied)' })
  createTuition(@Body() dto: CreateTuitionDto, @CurrentUser('id') actorId: string) {
    return this.finance.createTuition(dto, actorId);
  }

  @Post('tuitions/bulk-bill')
  @Permissions(Permission.MANAGE_FINANCE)
  @ApiOperation({ summary: 'Bulk bill all enrolled students for a semester using active fee structures' })
  bulkBillSemester(@Body() dto: BulkBillDto, @CurrentUser('id') actorId: string) {
    return this.finance.bulkBillSemester(dto, actorId);
  }

  // -------------------------------------------------------------- Scholarships

  @Get('scholarships')
  @Permissions(Permission.MANAGE_FINANCE)
  @ApiOperation({ summary: 'List scholarships' })
  listScholarships(
    @Query('type') type?: string,
    @Query('status') status?: string,
    @Query('search') search?: string,
  ) {
    return this.finance.listScholarships({ type, status, search });
  }

  @Post('scholarships')
  @Permissions(Permission.MANAGE_FINANCE)
  @ApiOperation({ summary: 'Create a scholarship programme' })
  createScholarship(@Body() dto: CreateScholarshipDto, @CurrentUser('id') actorId: string) {
    return this.finance.createScholarship(dto, actorId);
  }

  @Patch('scholarships/:id')
  @Permissions(Permission.MANAGE_FINANCE)
  @ApiOperation({ summary: 'Update a scholarship' })
  updateScholarship(
    @Param('id') id: string,
    @Body() dto: UpdateScholarshipDto,
    @CurrentUser('id') actorId: string,
  ) {
    return this.finance.updateScholarship(id, dto, actorId);
  }

  @Get('awards')
  @Permissions(Permission.MANAGE_FINANCE)
  @ApiOperation({ summary: 'List student scholarship awards' })
  listAwards(
    @Query('scholarshipId') scholarshipId?: string,
    @Query('studentProfileId') studentProfileId?: string,
  ) {
    return this.finance.listAwards({ scholarshipId, studentProfileId });
  }

  @Post('scholarships/:id/awards')
  @Permissions(Permission.MANAGE_FINANCE)
  @ApiOperation({ summary: 'Award a scholarship to a student' })
  createAward(
    @Param('id') id: string,
    @Body() dto: CreateAwardDto,
    @CurrentUser('id') actorId: string,
  ) {
    return this.finance.createAward(id, dto, actorId);
  }

  // ---------------------------------------------------------------- Discounts

  @Get('discounts')
  @Permissions(Permission.MANAGE_FINANCE)
  @ApiOperation({ summary: 'List fee discounts' })
  listDiscounts(
    @Query('type') type?: string,
    @Query('active') active?: string,
    @Query('search') search?: string,
  ) {
    return this.finance.listDiscounts({ type, active, search });
  }

  @Post('discounts')
  @Permissions(Permission.MANAGE_FINANCE)
  @ApiOperation({ summary: 'Create a discount policy' })
  createDiscount(@Body() dto: CreateDiscountDto, @CurrentUser('id') actorId: string) {
    return this.finance.createDiscount(dto, actorId);
  }

  @Patch('discounts/:id')
  @Permissions(Permission.MANAGE_FINANCE)
  @ApiOperation({ summary: 'Update a discount policy' })
  updateDiscount(
    @Param('id') id: string,
    @Body() dto: UpdateDiscountDto,
    @CurrentUser('id') actorId: string,
  ) {
    return this.finance.updateDiscount(id, dto, actorId);
  }

  // ----------------------------------------------------------------- Expenses

  @Get('expenses')
  @Permissions(Permission.MANAGE_FINANCE)
  @ApiOperation({ summary: 'List expenses' })
  listExpenses(
    @Query('category') category?: string,
    @Query('status') status?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.finance.listExpenses({
      category,
      status,
      page: page ? Number(page) : undefined,
      limit: limit ? Number(limit) : undefined,
    });
  }

  @Post('expenses')
  @Permissions(Permission.MANAGE_FINANCE)
  @ApiOperation({ summary: 'Record an expense' })
  createExpense(@Body() dto: CreateExpenseDto, @CurrentUser('id') actorId: string) {
    return this.finance.createExpense(dto, actorId);
  }

  @Patch('expenses/:id')
  @Permissions(Permission.MANAGE_FINANCE)
  @ApiOperation({ summary: 'Update an expense (status, amount, etc.)' })
  updateExpense(
    @Param('id') id: string,
    @Body() dto: UpdateExpenseDto,
    @CurrentUser('id') actorId: string,
  ) {
    return this.finance.updateExpense(id, dto, actorId);
  }

  // ------------------------------------------------------------------ Payroll

  @Get('employees')
  @Permissions(Permission.MANAGE_FINANCE)
  @ApiOperation({ summary: 'List payroll employees' })
  listEmployees(@Query('search') search?: string, @Query('active') active?: string) {
    return this.finance.listEmployees({ search, active });
  }

  @Post('employees')
  @Permissions(Permission.MANAGE_FINANCE)
  @ApiOperation({ summary: 'Add an employee for payroll' })
  createEmployee(@Body() dto: CreateEmployeeDto, @CurrentUser('id') actorId: string) {
    return this.finance.createEmployee(dto, actorId);
  }

  @Patch('employees/:id')
  @Permissions(Permission.MANAGE_FINANCE)
  @ApiOperation({ summary: 'Update an employee' })
  updateEmployee(
    @Param('id') id: string,
    @Body() dto: UpdateEmployeeDto,
    @CurrentUser('id') actorId: string,
  ) {
    return this.finance.updateEmployee(id, dto, actorId);
  }

  @Get('payroll')
  @Permissions(Permission.MANAGE_FINANCE)
  @ApiOperation({ summary: 'List payroll runs' })
  listPayrollRuns() {
    return this.finance.listPayrollRuns();
  }

  @Post('payroll')
  @Permissions(Permission.MANAGE_FINANCE)
  @ApiOperation({ summary: 'Create a payroll run for all active employees' })
  createPayrollRun(@Body() dto: CreatePayrollRunDto, @CurrentUser('id') actorId: string) {
    return this.finance.createPayrollRun(dto, actorId);
  }

  @Get('payroll/:id')
  @Permissions(Permission.MANAGE_FINANCE)
  @ApiOperation({ summary: 'Get a payroll run with its items' })
  getPayrollRun(@Param('id') id: string) {
    return this.finance.getPayrollRun(id);
  }

  @Patch('payroll/:id')
  @Permissions(Permission.MANAGE_FINANCE)
  @ApiOperation({ summary: 'Update a payroll run (title/period/status)' })
  updatePayrollRun(
    @Param('id') id: string,
    @Body() dto: UpdatePayrollRunDto,
    @CurrentUser('id') actorId: string,
  ) {
    return this.finance.updatePayrollRun(id, dto, actorId);
  }

  @Post('payroll/:id/process')
  @Permissions(Permission.MANAGE_FINANCE)
  @ApiOperation({ summary: 'Process a draft payroll run (compute totals)' })
  processPayrollRun(@Param('id') id: string, @CurrentUser('id') actorId: string) {
    return this.finance.processPayrollRun(id, actorId);
  }

  @Post('payroll/:id/pay')
  @Permissions(Permission.MANAGE_FINANCE)
  @ApiOperation({ summary: 'Mark a processed payroll run as paid' })
  payPayrollRun(@Param('id') id: string, @CurrentUser('id') actorId: string) {
    return this.finance.payPayrollRun(id, actorId);
  }

  @Post('payroll/:id/cancel')
  @Permissions(Permission.MANAGE_FINANCE)
  @ApiOperation({ summary: 'Cancel a payroll run' })
  cancelPayrollRun(@Param('id') id: string, @CurrentUser('id') actorId: string) {
    return this.finance.cancelPayrollRun(id, actorId);
  }

  @Patch('payroll/:id/items/:itemId')
  @Permissions(Permission.MANAGE_FINANCE)
  @ApiOperation({ summary: 'Adjust a payroll item (basic/allowances/deductions)' })
  updatePayrollItem(
    @Param('id') id: string,
    @Param('itemId') itemId: string,
    @Body() dto: PayrollItemDto,
  ) {
    return this.finance.updatePayrollItem(id, itemId, dto);
  }

  // ----------------------------------------------------------------- Reports

  @Get('reports')
  @Permissions(Permission.MANAGE_FINANCE)
  @ApiOperation({ summary: 'Consolidated financial reports (P&L, revenue, expenses, payroll)' })
  reports() {
    return this.finance.financialReports();
  }

  @Get('reports/revenue')
  @Permissions(Permission.MANAGE_FINANCE)
  @ApiOperation({ summary: 'Revenue by fee type' })
  revenueByFeeType() {
    return this.finance.revenueByFeeType();
  }

  @Get('reports/expenses')
  @Permissions(Permission.MANAGE_FINANCE)
  @ApiOperation({ summary: 'Expenses by category' })
  expenseByCategory() {
    return this.finance.expenseByCategory();
  }
}
