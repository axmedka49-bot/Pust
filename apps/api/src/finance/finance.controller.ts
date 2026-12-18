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
  CreateExpenseDto,
  CreateFeeStructureDto,
  CreateInvoiceDto,
  CreateScholarshipDto,
  ExpenseStatusDto,
  RecordPaymentDto,
  SplitInvoiceDto,
  RefundInvoiceDto,
  UpdateFinanceSettingsDto,
  ReversePaymentDto,
  ApplyCreditDto,
  RefundCreditDto,
  UpdateDiscountDto,
  UpdateExpenseDto,
  UpdateFeeStructureDto,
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
    @Query('programId') programId?: string,
    @Query('batchId') batchId?: string,
    @Query('semesterId') semesterId?: string,
  ) {
    return this.finance.listInvoices({
      page: page ? Number(page) : undefined,
      limit: limit ? Number(limit) : undefined,
      search,
      status,
      feeType,
      studentProfileId,
      programId,
      batchId,
      semesterId,
    });
  }

  @Get('invoices/bulk-bill/preview')
  @Permissions(Permission.MANAGE_FINANCE)
  @ApiOperation({ summary: 'Students who would be billed for a semester, with amounts' })
  previewBulkBill(@Query('semesterId') semesterId: string, @Query('programId') programId?: string, @Query('batchId') batchId?: string) {
    return this.finance.previewBulkBill({ semesterId, programId, batchId });
  }

  @Post('invoices')
  @Permissions(Permission.MANAGE_FINANCE)
  @ApiOperation({ summary: 'Create an invoice for a student' })
  createInvoice(@Body() dto: CreateInvoiceDto, @CurrentUser('id') actorId: string) {
    return this.finance.createInvoice(dto, actorId);
  }

  @Get('invoices/:id/pdf')
  @Permissions(Permission.MANAGE_FINANCE)
  @ApiOperation({ summary: 'Invoice as a PDF (for preview, print and download)' })
  async invoicePdf(@Param('id', ParseUUIDPipe) id: string, @Res() res: Response) {
    const buffer = await this.finance.generateInvoiceBuffer(id);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `inline; filename="invoice-${id.slice(-6)}.pdf"`);
    res.send(buffer);
  }

  @Get('invoices/:id')
  @Permissions(Permission.MANAGE_FINANCE)
  @ApiOperation({ summary: 'Get invoice detail with payments' })
  getInvoice(@Param('id') id: string) {
    return this.finance.getInvoice(id);
  }

  @Post('invoices/:id/payments')
  @Permissions(Permission.RECORD_PAYMENTS)
  @ApiOperation({ summary: 'Record a payment against an invoice' })
  recordPayment(
    @Param('id') id: string,
    @Body() dto: RecordPaymentDto,
    @CurrentUser('id') actorId: string,
  ) {
    return this.finance.recordPayment(id, dto, actorId);
  }

  @Post('invoices/:id/apply-credit')
  @Permissions(Permission.RECORD_PAYMENTS)
  @ApiOperation({ summary: "Pay an invoice from the student's credit" })
  applyCredit(@Param('id', ParseUUIDPipe) id: string, @Body() dto: ApplyCreditDto, @CurrentUser('id') actorId: string) {
    return this.finance.applyCredit(id, dto, actorId);
  }

  @Post('payments/:paymentId/reverse')
  @Permissions(Permission.REVERSE_PAYMENTS)
  @ApiOperation({ summary: 'Reverse a payment (the original is kept; a negative payment is added)' })
  reversePayment(
    @Param('paymentId', ParseUUIDPipe) paymentId: string,
    @Body() dto: ReversePaymentDto,
    @CurrentUser('id') actorId: string,
  ) {
    return this.finance.reversePayment(paymentId, dto, actorId);
  }

  @Get('students/:studentProfileId/credit')
  @Permissions(Permission.MANAGE_FINANCE)
  @ApiOperation({ summary: "A student's credit balance and its history" })
  credit(@Param('studentProfileId', ParseUUIDPipe) studentProfileId: string) {
    return this.finance.getCredit(studentProfileId);
  }

  @Post('students/:studentProfileId/credit/refund')
  @Permissions(Permission.REVERSE_PAYMENTS)
  @ApiOperation({ summary: "Pay a student's credit back" })
  refundCredit(
    @Param('studentProfileId', ParseUUIDPipe) studentProfileId: string,
    @Body() dto: RefundCreditDto,
    @CurrentUser('id') actorId: string,
  ) {
    return this.finance.refundCredit(studentProfileId, dto, actorId);
  }

  @Get('payments')
  @Permissions(Permission.MANAGE_FINANCE)
  @ApiOperation({ summary: 'List all payments (paginated, searchable)' })
  listPayments(
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Query('method') method?: string,
    @Query('search') search?: string,
    @Query('programId') programId?: string,
    @Query('batchId') batchId?: string,
    @Query('semesterId') semesterId?: string,
  ) {
    return this.finance.listPayments({
      page: page ? Number(page) : undefined,
      limit: limit ? Number(limit) : undefined,
      method,
      search,
      programId,
      batchId,
      semesterId,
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

  @Post('invoices/:id/installments')
  @Permissions(Permission.MANAGE_FINANCE)
  @ApiOperation({ summary: 'Split an unpaid invoice into installments (or back to one payment)' })
  setInstallments(@Param('id', ParseUUIDPipe) id: string, @Body() dto: SplitInvoiceDto, @CurrentUser('id') actorId: string) {
    return this.finance.setInstallments(id, dto, actorId);
  }

  @Post('invoices/:id/refund')
  @Permissions(Permission.REVERSE_PAYMENTS)
  @ApiOperation({ summary: 'Cancel a paid invoice and return part of the payment as student credit' })
  refundInvoice(@Param('id', ParseUUIDPipe) id: string, @Body() dto: RefundInvoiceDto, @CurrentUser('id') actorId: string) {
    return this.finance.refundInvoice(id, dto, actorId);
  }

  @Get('withdrawals')
  @Permissions(Permission.MANAGE_FINANCE)
  @ApiOperation({ summary: 'Paid invoices of students who withdrew from the semester' })
  withdrawals() {
    return this.finance.withdrawalReview();
  }

  @Get('settings')
  @Permissions(Permission.MANAGE_FINANCE)
  @ApiOperation({ summary: 'How billing reacts to registration, withdrawal and program change' })
  settings() {
    return this.finance.settings();
  }

  @Patch('settings')
  @Permissions(Permission.MANAGE_FINANCE)
  @ApiOperation({ summary: 'Change the billing settings' })
  updateSettings(@Body() dto: UpdateFinanceSettingsDto, @CurrentUser('id') actorId: string) {
    return this.finance.updateSettings(dto, actorId);
  }

  @Post('invoices/:id/cancel')
  @Permissions(Permission.RECORD_PAYMENTS)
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

  // -------------------------------------------------------------- Bulk billing

  @Post('invoices/bulk-bill')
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
  @ApiOperation({ summary: 'Update an expense (not its status)' })
  updateExpense(
    @Param('id') id: string,
    @Body() dto: UpdateExpenseDto,
    @CurrentUser('id') actorId: string,
  ) {
    // Changing the status is a separate permission (see the route below).
    return this.finance.updateExpense(id, { ...dto, status: undefined }, actorId);
  }

  @Post('expenses/:id/status')
  @Permissions(Permission.APPROVE_EXPENSES)
  @ApiOperation({ summary: 'Approve, pay or reject an expense' })
  setExpenseStatus(
    @Param('id') id: string,
    @Body() dto: ExpenseStatusDto,
    @CurrentUser('id') actorId: string,
  ) {
    return this.finance.updateExpense(id, { status: dto.status }, actorId);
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
