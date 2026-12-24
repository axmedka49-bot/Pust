import {
  BadRequestException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import PDFDocument from 'pdfkit';
import {
  DiscountType,
  ExpenseStatus,
  FeeType,
  InvoiceStatus,
  Prisma,
} from '@prisma/client';
import { dueByNow, splitInstallments, type InstallmentLike } from './installments';
import { PrismaService } from '../prisma/prisma.service';
import { loadBrand, pdfLetterhead } from '../settings/document-brand';
import { AuditService } from '../audit/audit.service';
import {
  BulkBillDto,
  SplitInvoiceDto,
  RefundInvoiceDto,
  UpdateFinanceSettingsDto,
  CreateAwardDto,
  CreateDiscountDto,
  CreateEmployeeDto,
  CreateExpenseDto,
  CreateFeeStructureDto,
  CreateInvoiceDto,
  CreatePayrollRunDto,
  CreateScholarshipDto,
  PayrollItemDto,
  RecordPaymentDto,
  ReversePaymentDto,
  ApplyCreditDto,
  RefundCreditDto,
  UpdateDiscountDto,
  UpdateEmployeeDto,
  UpdateExpenseDto,
  UpdateFeeStructureDto,
  UpdatePayrollRunDto,
  UpdateScholarshipDto,
} from './dto/finance.dto';

const billableInclude = {
  user: true,
  academicProgram: { include: { department: true } },
  campus: true,
  awards: {
    where: { status: 'ACTIVE' as const, OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }] },
    include: { scholarship: true },
  },
} satisfies Prisma.StudentProfileInclude;
type BillableStudent = Prisma.StudentProfileGetPayload<{ include: typeof billableInclude }>;

@Injectable()
export class FinanceService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  // ------------------------------------------------------------- Invoices

  /** Narrow a list to one program or batch of students. */
  private studentFilter(p: { programId?: string; batchId?: string }): Prisma.StudentProfileWhereInput | undefined {
    if (!p.programId && !p.batchId) return undefined;
    return { ...(p.programId ? { programId: p.programId } : {}), ...(p.batchId ? { batchId: p.batchId } : {}) };
  }

  async listInvoices(params: {
    page?: number;
    limit?: number;
    search?: string;
    status?: string;
    studentProfileId?: string;
    feeType?: string;
    programId?: string;
    batchId?: string;
    semesterId?: string;
  }) {
    const page = Math.max(params.page ?? 1, 1);
    const limit = Math.min(Math.max(params.limit ?? 20, 1), 500);
    const where: Prisma.InvoiceWhereInput = {};

    if (params.status) where.status = params.status as never;
    if (params.studentProfileId) where.studentProfileId = params.studentProfileId;
    if (params.feeType) where.feeType = params.feeType as never;
    if (params.semesterId) where.semesterId = params.semesterId;
    const who = this.studentFilter(params);
    if (who) where.studentProfile = who;
    if (params.search) {
      where.OR = [
        { number: { contains: params.search, mode: 'insensitive' } },
        { item: { contains: params.search, mode: 'insensitive' } },
        { studentProfile: { studentId: { contains: params.search, mode: 'insensitive' } } },
        { studentProfile: { user: { firstName: { contains: params.search, mode: 'insensitive' } } } },
        { studentProfile: { user: { lastName: { contains: params.search, mode: 'insensitive' } } } },
      ];
    }

    const [total, data] = await this.prisma.$transaction([
      this.prisma.invoice.count({ where }),
      this.prisma.invoice.findMany({
        where,
        include: {
          studentProfile: { include: { user: true } },
          semester: { select: { name: true } },
          payments: { orderBy: { paidAt: 'desc' } },
          installments: { orderBy: { seq: 'asc' } },
        },
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
    ]);

    return { data, meta: { page, limit, total, totalPages: Math.ceil(total / limit) } };
  }

  async getInvoice(id: string) {
    const invoice = await this.prisma.invoice.findUnique({
      where: { id },
      include: {
        studentProfile: { include: { user: true, campus: true } },
        semester: { select: { name: true } },
        payments: { orderBy: { paidAt: 'desc' } },
        installments: { orderBy: { seq: 'asc' } },
      },
    });
    if (!invoice) throw new NotFoundException('Invoice not found');
    return invoice;
  }

  /**
   * Issues an invoice. The amount is the fee before any reduction; a discount and a
   * scholarship award, when given, are taken off it and the invoice holds what is left to pay.
   */
  async createInvoice(dto: CreateInvoiceDto, actorId?: string) {
    const student = await this.prisma.studentProfile.findUnique({
      where: { id: dto.studentProfileId },
      include: { user: true },
    });
    if (!student) throw new BadRequestException('Student not found');

    let discountAmount = 0;
    if (dto.discountId) {
      const discount = await this.prisma.discount.findUnique({ where: { id: dto.discountId } });
      if (!discount || !discount.active) throw new BadRequestException('Discount is not active');
      discountAmount =
        discount.type === DiscountType.PERCENTAGE
          ? Math.min(dto.amount, (dto.amount * discount.value) / 100)
          : Math.min(dto.amount, discount.value);
    }

    let scholarshipAmount = 0;
    if (dto.scholarshipId) {
      const award = await this.prisma.studentAward.findUnique({
        where: { id: dto.scholarshipId },
        include: { scholarship: true },
      });
      if (!award || award.studentProfileId !== dto.studentProfileId) {
        throw new BadRequestException('Scholarship award not found for this student');
      }
      if (award.scholarship.status !== 'ACTIVE' || award.status !== 'ACTIVE') {
        throw new BadRequestException('Scholarship award is not active');
      }
      if (award.expiresAt && award.expiresAt < new Date()) throw new BadRequestException('Scholarship award has expired');
      scholarshipAmount = Math.min(dto.amount - discountAmount, award.amount);
    }

    const amount = Math.max(0, dto.amount - discountAmount - scholarshipAmount);
    const count = dto.installments ?? 1;
    const parts: InstallmentLike[] =
      count > 1 ? splitInstallments(amount, count, dto.dueDate ? new Date(dto.dueDate) : new Date(), dto.intervalMonths ?? 1) : [];
    // With installments the invoice is fully due on its last installment.
    const dueDate = parts.length ? parts[parts.length - 1].dueDate : dto.dueDate ? new Date(dto.dueDate) : null;
    const invoice = await this.prisma.invoice.create({
      data: {
        studentProfileId: dto.studentProfileId,
        semesterId: dto.semesterId,
        feeStructureId: dto.feeStructureId,
        item: dto.item,
        description: dto.description,
        feeType: dto.feeType,
        amount,
        discountAmount,
        scholarshipAmount,
        dueDate,
        status: this.computeStatus(amount, 0, dueDate, parts),
        installments: { create: parts.map((p, i) => ({ seq: i + 1, amount: p.amount, dueDate: p.dueDate })) },
      },
      include: { studentProfile: { include: { user: true } } },
    });

    await this.notifyStudent(dto.studentProfileId, 'FEES', `New invoice: ${dto.item}`, `An invoice of ${amount.toFixed(2)} has been issued to your account.`, '/student/fees');
    await this.audit.record({
      userId: actorId,
      action: 'finance.invoice.create',
      entityType: 'Invoice',
      entityId: invoice.id,
      meta: { studentId: student.studentId, amount, discountAmount, scholarshipAmount },
    });

    return invoice;
  }

  async cancelInvoice(id: string, actorId?: string) {
    const invoice = await this.getInvoice(id);
    if (invoice.status === 'PAID') throw new BadRequestException('Cannot cancel a paid invoice');
    if (invoice.paidAmount > 0.004) throw new BadRequestException('Money has been paid on this invoice. Use a refund to cancel it.');
    if (invoice.status === 'CANCELLED') throw new BadRequestException('This invoice is already cancelled');

    const updated = await this.prisma.invoice.update({
      where: { id },
      data: { status: 'CANCELLED' },
    });
    await this.audit.record({
      userId: actorId,
      action: 'finance.invoice.cancel',
      entityType: 'Invoice',
      entityId: id,
    });
    return updated;
  }

  // -------------------------------------------------------------- Payments

  async listPayments(params: {
    page?: number;
    limit?: number;
    method?: string;
    search?: string;
    programId?: string;
    batchId?: string;
    semesterId?: string;
  } = {}) {
    const page = Math.max(params.page ?? 1, 1);
    const limit = Math.min(Math.max(params.limit ?? 50, 1), 500);
    const where: Prisma.PaymentWhereInput = {};
    if (params.method) where.method = params.method as never;
    if (params.semesterId) where.invoice = { semesterId: params.semesterId };
    const who = this.studentFilter(params);
    if (who) where.invoice = { ...(where.invoice as object), studentProfile: who };
    if (params.search) {
      where.OR = [
        { ref: { contains: params.search, mode: 'insensitive' } },
        { receiptNumber: { contains: params.search, mode: 'insensitive' } },
        { invoice: { number: { contains: params.search, mode: 'insensitive' } } },
        { invoice: { item: { contains: params.search, mode: 'insensitive' } } },
        { invoice: { studentProfile: { studentId: { contains: params.search, mode: 'insensitive' } } } },
        { invoice: { studentProfile: { user: { firstName: { contains: params.search, mode: 'insensitive' } } } } },
        { invoice: { studentProfile: { user: { lastName: { contains: params.search, mode: 'insensitive' } } } } },
      ];
    }

    const [total, data] = await this.prisma.$transaction([
      this.prisma.payment.count({ where }),
      this.prisma.payment.findMany({
        where,
        include: {
          invoice: { include: { studentProfile: { include: { user: true } } } },
          recorder: { select: { firstName: true, lastName: true } },
          reversal: { select: { receiptNumber: true } },
          reversalOf: { select: { receiptNumber: true } },
        },
        orderBy: { paidAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
    ]);
    return { data, meta: { page, limit, total, totalPages: Math.ceil(total / limit) } };
  }

  /**
   * Takes a payment. What fits the invoice is applied to it; anything above the balance is
   * kept as student credit instead of being refused.
   */
  async recordPayment(id: string, dto: RecordPaymentDto, actorId?: string) {
    const { invoice, applied, excess, receiptNumber } = await this.prisma.$transaction(async (tx) => {
      // Lock the invoice so two payments at once cannot both pass the balance check.
      await tx.$queryRaw`SELECT "id" FROM "invoices" WHERE "id" = ${id} FOR UPDATE`;
      const current = await tx.invoice.findUnique({ where: { id } });
      if (!current) throw new NotFoundException('Invoice not found');
      if (current.status === 'CANCELLED') throw new BadRequestException('Cannot pay a cancelled invoice');
      if (current.status === 'PAID') throw new BadRequestException('Invoice is already fully paid');
      if (dto.method === 'STUDENT_CREDIT') throw new BadRequestException('Use "Apply credit" to pay from a student\'s credit');

      const outstanding = Math.max(current.amount - current.paidAmount, 0);
      const applied = Math.min(dto.amount, outstanding);
      const excess = Number((dto.amount - applied).toFixed(2));
      const paidAmount = current.paidAmount + applied;

      const payment = await tx.payment.create({
        data: {
          invoiceId: id,
          amount: applied,
          excess,
          method: dto.method ?? 'CARD',
          ref: dto.ref,
          recordedBy: actorId,
        },
      });
      if (excess > 0.001) {
        await tx.studentCredit.create({
          data: {
            studentProfileId: current.studentProfileId,
            amount: excess,
            reason: `Overpayment on ${current.number}`,
            paymentId: payment.id,
            invoiceId: id,
            createdBy: actorId,
          },
        });
      }
      await tx.invoice.update({
        where: { id },
        data: { paidAmount, status: await this.statusIn(tx, id, current.amount, paidAmount, current.dueDate) },
      });
      return { invoice: current, applied, excess, receiptNumber: payment.receiptNumber };
    });

    await this.notifyStudent(invoice.studentProfileId, 'FEES', `Payment received: ${invoice.item}`, `A payment of ${(applied + excess).toFixed(2)} was recorded (receipt ${receiptNumber}).`, '/student/fees');
    await this.audit.record({
      userId: actorId,
      action: 'finance.payment.record',
      entityType: 'Invoice',
      entityId: id,
      meta: { amount: applied, excess, method: dto.method ?? 'CARD', receiptNumber },
    });

    return this.getInvoice(id);
  }

  /**
   * Undoes a payment with a new negative payment. The original and its receipt are kept as they
   * were; the invoice goes back to what it owed before.
   */
  async reversePayment(paymentId: string, dto: ReversePaymentDto, actorId?: string) {
    const result = await this.prisma.$transaction(async (tx) => {
      const original = await tx.payment.findUnique({ where: { id: paymentId }, include: { invoice: true, reversal: true } });
      if (!original) throw new NotFoundException('Payment not found');
      if (original.amount < 0 || original.reversalOfId) throw new BadRequestException('A reversal cannot be reversed');
      if (original.reversal) throw new BadRequestException('This payment has already been reversed');

      await tx.$queryRaw`SELECT "id" FROM "invoices" WHERE "id" = ${original.invoiceId} FOR UPDATE`;
      const invoice = await tx.invoice.findUniqueOrThrow({ where: { id: original.invoiceId } });

      // A payment that paid from credit gives the credit back; one that left credit takes it away.
      if (original.excess > 0.001) {
        const held = await tx.studentCredit.aggregate({ where: { studentProfileId: invoice.studentProfileId }, _sum: { amount: true } });
        if ((held._sum.amount ?? 0) < original.excess - 0.001) {
          throw new BadRequestException('The credit from this payment has already been used or refunded');
        }
      }

      const reversal = await tx.payment.create({
        data: {
          invoiceId: original.invoiceId,
          amount: -original.amount,
          method: original.method,
          ref: `Reversal of ${original.receiptNumber}`,
          recordedBy: actorId,
          reversalOfId: original.id,
          reversalReason: dto.reason,
        },
      });
      if (original.excess > 0.001) {
        await tx.studentCredit.create({
          data: {
            studentProfileId: invoice.studentProfileId,
            amount: -original.excess,
            reason: `Reversal of ${original.receiptNumber}`,
            paymentId: reversal.id,
            invoiceId: invoice.id,
            createdBy: actorId,
          },
        });
      }
      if (original.method === 'STUDENT_CREDIT') {
        await tx.studentCredit.create({
          data: {
            studentProfileId: invoice.studentProfileId,
            amount: original.amount,
            reason: `Reversal of ${original.receiptNumber}`,
            paymentId: reversal.id,
            invoiceId: invoice.id,
            createdBy: actorId,
          },
        });
      }
      const paidAmount = Math.max(invoice.paidAmount - original.amount, 0);
      await tx.invoice.update({
        where: { id: invoice.id },
        data: {
          paidAmount,
          status: invoice.status === 'CANCELLED' ? 'CANCELLED' : await this.statusIn(tx, invoice.id, invoice.amount, paidAmount, invoice.dueDate),
        },
      });
      return { reversal, original, invoice };
    });

    await this.audit.record({
      userId: actorId,
      action: 'finance.payment.reverse',
      entityType: 'Payment',
      entityId: paymentId,
      meta: { receiptNumber: result.original.receiptNumber, amount: result.original.amount, reason: dto.reason },
    });
    return result.reversal;
  }

  // ------------------------------------------------------------ Student credit

  async getCredit(studentProfileId: string) {
    const entries = await this.prisma.studentCredit.findMany({
      where: { studentProfileId },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
    const sum = await this.prisma.studentCredit.aggregate({ where: { studentProfileId }, _sum: { amount: true } });
    return { balance: Number((sum._sum.amount ?? 0).toFixed(2)), entries };
  }

  /** Pays an invoice from the student's credit, as much as the balance and the invoice allow. */
  async applyCredit(invoiceId: string, dto: ApplyCreditDto, actorId?: string) {
    await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "invoices" WHERE "id" = ${invoiceId} FOR UPDATE`;
      const invoice = await tx.invoice.findUnique({ where: { id: invoiceId } });
      if (!invoice) throw new NotFoundException('Invoice not found');
      if (invoice.status === 'CANCELLED' || invoice.status === 'PAID') throw new BadRequestException(`This invoice is ${invoice.status.toLowerCase()}`);

      // Lock the student's credit rows' owner so two applications cannot spend the same credit.
      await tx.$queryRaw`SELECT "id" FROM "student_profiles" WHERE "id" = ${invoice.studentProfileId} FOR UPDATE`;
      const held = await tx.studentCredit.aggregate({ where: { studentProfileId: invoice.studentProfileId }, _sum: { amount: true } });
      const available = held._sum.amount ?? 0;
      const outstanding = invoice.amount - invoice.paidAmount;
      const applied = Number(Math.min(dto.amount ?? Infinity, available, outstanding).toFixed(2));
      if (applied <= 0) throw new BadRequestException('This student has no credit to apply');

      const payment = await tx.payment.create({
        data: { invoiceId, amount: applied, method: 'STUDENT_CREDIT', ref: 'Student credit', recordedBy: actorId },
      });
      await tx.studentCredit.create({
        data: {
          studentProfileId: invoice.studentProfileId,
          amount: -applied,
          reason: `Applied to ${invoice.number}`,
          paymentId: payment.id,
          invoiceId,
          createdBy: actorId,
        },
      });
      const paidAmount = invoice.paidAmount + applied;
      await tx.invoice.update({
        where: { id: invoiceId },
        data: { paidAmount, status: await this.statusIn(tx, invoiceId, invoice.amount, paidAmount, invoice.dueDate) },
      });
    });
    await this.audit.record({ userId: actorId, action: 'finance.credit.apply', entityType: 'Invoice', entityId: invoiceId });
    return this.getInvoice(invoiceId);
  }

  /** Pays credit back to the student. The money leaves the university, so it needs a reason. */
  async refundCredit(studentProfileId: string, dto: RefundCreditDto, actorId?: string) {
    const entry = await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "student_profiles" WHERE "id" = ${studentProfileId} FOR UPDATE`;
      const held = await tx.studentCredit.aggregate({ where: { studentProfileId }, _sum: { amount: true } });
      if (dto.amount > (held._sum.amount ?? 0) + 0.001) throw new BadRequestException('The refund is more than the credit the student holds');
      return tx.studentCredit.create({
        data: { studentProfileId, amount: -dto.amount, reason: `Refunded: ${dto.reason}`, createdBy: actorId },
      });
    });
    await this.audit.record({ userId: actorId, action: 'finance.credit.refund', entityType: 'StudentProfile', entityId: studentProfileId, meta: { amount: dto.amount, reason: dto.reason } });
    return entry;
  }

  async getPaymentWithInvoice(id: string) {
    const payment = await this.prisma.payment.findUnique({
      where: { id },
      include: {
        recorder: { select: { firstName: true, lastName: true } },
        invoice: {
          include: {
            studentProfile: { include: { user: true, campus: true } },
            semester: true,
          },
        },
      },
    });
    if (!payment) throw new NotFoundException('Payment not found');
    return payment;
  }

  /** Invoice as a PDF: the same file is shown in the preview, printed and downloaded. */
  async generateInvoiceBuffer(id: string): Promise<Buffer> {
    const inv = await this.getInvoice(id);
    const student = inv.studentProfile;
    const number = inv.number;
    const money = (n: number) => n.toFixed(2);
    const brand = await loadBrand(this.prisma);
    const gross = inv.amount + inv.discountAmount + inv.scholarshipAmount;

    return new Promise<Buffer>((resolve, reject) => {
      const doc = new PDFDocument({ size: 'A4', margin: 40 });
      const chunks: Buffer[] = [];
      doc.on('data', (c: Buffer) => chunks.push(c));
      doc.on('end', () => resolve(Buffer.concat(chunks)));
      doc.on('error', reject);

      const left = 40;
      const right = 555;
      pdfLetterhead(doc, brand);
      doc.moveDown(0.2);
      doc.font('Helvetica-Bold').fontSize(14).fillColor(brand.primaryColor).text('INVOICE', { align: 'center' });
      doc.moveDown(0.8);

      doc.font('Helvetica-Bold').fontSize(10).fillColor('#374151');
      doc.text(`Invoice No: ${number}`);
      doc.text(`Issued: ${inv.createdAt.toLocaleDateString()}`);
      doc.text(`Due: ${inv.dueDate ? inv.dueDate.toLocaleDateString() : 'On receipt'}`);
      doc.text(`Status: ${inv.status.replace('_', ' ')}`);
      doc.moveDown(0.8);

      doc.fontSize(11).fillColor('#1f2937').text('Billed to');
      doc.moveDown(0.2);
      doc.font('Helvetica').fontSize(10).fillColor('#4b5563');
      doc.text(`${student.user.firstName} ${student.user.lastName}`);
      doc.text(`Student ID: ${student.studentId}`);
      doc.text(`Email: ${student.user.email}`);
      if (student.campus?.name) doc.text(`Campus: ${student.campus.name}`);
      doc.moveDown(0.8);

      doc.font('Helvetica-Bold').fontSize(11).fillColor('#1f2937').text('Charge');
      doc.moveDown(0.2);
      doc.font('Helvetica').fontSize(10).fillColor('#4b5563');
      doc.text(`Item: ${inv.item}`);
      if (inv.description) doc.text(`Description: ${inv.description}`);
      if (inv.feeType) doc.text(`Fee type: ${inv.feeType}`);
      if (inv.semester?.name) doc.text(`Semester: ${inv.semester.name}`);
      doc.moveDown(0.8);

      const line = (label: string, value: string, bold = false) => {
        const y = doc.y;
        doc.font(bold ? 'Helvetica-Bold' : 'Helvetica').fontSize(10).fillColor(bold ? '#111827' : '#4b5563');
        doc.text(label, left, y, { width: 300 });
        doc.text(value, right - 120, y, { width: 120, align: 'right' });
        doc.moveDown(0.4);
      };
      line('Fee', money(gross));
      if (inv.discountAmount > 0) line('Discount', `-${money(inv.discountAmount)}`);
      if (inv.scholarshipAmount > 0) line('Scholarship', `-${money(inv.scholarshipAmount)}`);
      doc.moveTo(left, doc.y).lineTo(right, doc.y).stroke('#e5e7eb');
      doc.moveDown(0.4);
      line('Amount due', money(inv.amount), true);
      line('Paid so far', money(inv.paidAmount));
      line('Outstanding balance', money(Math.max(inv.amount - inv.paidAmount, 0)), true);

      if (inv.installments.length > 0) {
        doc.moveDown(0.6);
        doc.font('Helvetica-Bold').fontSize(11).fillColor('#1f2937').text('Payment schedule', left);
        doc.moveDown(0.2);
        let covered = inv.paidAmount;
        for (const part of inv.installments) {
          const paidPart = Math.min(Math.max(covered, 0), part.amount);
          covered -= part.amount;
          line(`${part.seq}. Due ${part.dueDate.toLocaleDateString()}${paidPart >= part.amount - 0.004 ? '  (paid)' : ''}`, money(part.amount));
        }
      }

      if (inv.payments.length > 0) {
        doc.moveDown(0.6);
        doc.font('Helvetica-Bold').fontSize(11).fillColor('#1f2937').text('Payments received', left);
        doc.moveDown(0.2);
        for (const p of [...inv.payments].reverse()) {
          line(`${p.paidAt.toLocaleDateString()}  ${p.receiptNumber}  ${p.method.replace('_', ' ')}${p.reversalOfId ? '  (reversal)' : ''}`, money(p.amount));
        }
      }

      doc.moveDown(1.5);
      doc.font('Helvetica').fontSize(9).fillColor('#9ca3af').text(`Generated by the ${brand.systemTitle} system. For queries, contact the finance office.`, left, doc.y, { align: 'center', width: right - left });
      doc.end();
    });
  }

  async generateReceiptBuffer(paymentId: string): Promise<Buffer> {
    const payment = await this.getPaymentWithInvoice(paymentId);
    const inv = payment.invoice;
    const student = inv.studentProfile;
    const receiptNo = payment.receiptNumber;
    const brand = await loadBrand(this.prisma);

    return new Promise<Buffer>((resolve, reject) => {
      const doc = new PDFDocument({ size: 'A4', margin: 40 });
      const chunks: Buffer[] = [];
      doc.on('data', (c: Buffer) => chunks.push(c));
      doc.on('end', () => resolve(Buffer.concat(chunks)));
      doc.on('error', reject);

      // Header
      pdfLetterhead(doc, brand);
      doc.moveDown(0.2);
      doc.font('Helvetica-Bold').fontSize(14).fillColor(brand.primaryColor).text(payment.reversalOfId ? 'PAYMENT REVERSAL' : 'PAYMENT RECEIPT', { align: 'center' });
      doc.moveDown(0.4);

      // Receipt number and date
      doc.fontSize(10).fillColor('#374151').font('Helvetica-Bold');
      doc.text(`Receipt No: ${receiptNo}`);
      doc.text(`Date: ${payment.paidAt.toLocaleString()}`);
      doc.text(`Invoice No: ${inv.number}`);
      if (payment.recorder) doc.text(`Received by: ${payment.recorder.firstName} ${payment.recorder.lastName}`);
      if (payment.reversalOfId) doc.text(`Reason: ${payment.reversalReason ?? ''}`);
      doc.moveDown(0.8);

      // Student info
      doc.fontSize(11).fillColor('#1f2937').font('Helvetica-Bold').text('Student Information');
      doc.moveDown(0.2);
      doc.font('Helvetica').fontSize(10).fillColor('#4b5563');
      doc.text(`Name: ${student.user.firstName} ${student.user.lastName}`);
      doc.text(`Student ID: ${student.studentId}`);
      doc.text(`Email: ${student.user.email}`);
      if (student.campus?.name) doc.text(`Campus: ${student.campus.name}`);
      doc.moveDown(0.8);

      // Invoice info
      doc.fontSize(11).fillColor('#1f2937').font('Helvetica-Bold').text('Invoice Details');
      doc.moveDown(0.2);
      doc.font('Helvetica').fontSize(10).fillColor('#4b5563');
      doc.text(`Item: ${inv.item}`);
      if (inv.description) doc.text(`Description: ${inv.description}`);
      doc.text(`Fee type: ${inv.feeType ?? 'N/A'}`);
      if (inv.semester?.name) doc.text(`Semester: ${inv.semester.name}`);
      doc.moveDown(0.8);

      // Payment table
      doc.fontSize(11).fillColor('#1f2937').font('Helvetica-Bold').text('Payment Breakdown');
      doc.moveDown(0.2);

      const left = 40;
      const right = 520;
      const rowY = doc.y;
      const line = (label: string, value: string) => {
        doc.font('Helvetica').fontSize(10).fillColor('#4b5563').text(label, left, doc.y, { width: 200 });
        doc.font('Helvetica-Bold').fontSize(10).fillColor('#111827').text(value, right - 120, doc.y - 14, { width: 120, align: 'right' });
        doc.moveDown(0.4);
      };

      line('Total invoice amount', `${inv.amount.toFixed(2)}`);
      line(payment.amount < 0 ? 'Amount reversed' : 'Applied to invoice', `${payment.amount.toFixed(2)}`);
      if (payment.excess > 0) line('Kept as student credit', `${payment.excess.toFixed(2)}`);
      line('Payment method', `${payment.method}`);
      if (payment.ref) line('Reference', `${payment.ref}`);
      line('Invoice paid so far', `${inv.paidAmount.toFixed(2)}`);
      line('Outstanding balance', `${(inv.amount - inv.paidAmount).toFixed(2)}`);
      doc.moveDown(0.4);
      doc.moveTo(left, doc.y).lineTo(right, doc.y).stroke('#e5e7eb');
      doc.moveDown(0.4);
      doc.font('Helvetica-Bold').fontSize(12).fillColor('#111827')
        .text(payment.amount < 0 ? 'Reversed:' : 'Total received:', left, doc.y);
      doc.text(`${(payment.amount + payment.excess).toFixed(2)}`, right - 120, doc.y - 14, { width: 120, align: 'right' });
      doc.moveDown(1.5);

      // Footer
      doc.font('Helvetica').fontSize(9).fillColor('#9ca3af').text(`This receipt was generated by the ${brand.systemTitle} system.`, { align: 'center' });
      doc.text('For queries, contact the finance office.', { align: 'center' });

      doc.end();
    });
  }

  // ----------------------------------------------------------- Fee structure

  async listFeeStructures(params: { type?: string; active?: string; search?: string } = {}) {
    const where: Prisma.FeeStructureWhereInput = {};
    if (params.type) where.type = params.type as never;
    if (params.active !== undefined) where.active = params.active === 'true';
    if (params.search) {
      where.OR = [
        { name: { contains: params.search, mode: 'insensitive' } },
        { code: { contains: params.search, mode: 'insensitive' } },
      ];
    }
    return this.prisma.feeStructure.findMany({
      where,
      include: {
        program: true,
        faculty: true,
        department: true,
        campus: true,
        academicYear: { select: { id: true, name: true } },
        batch: { select: { id: true, name: true } },
        _count: { select: { invoices: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async createFeeStructure(dto: CreateFeeStructureDto, actorId?: string) {
    const fee = await this.prisma.feeStructure.create({ data: dto as Prisma.FeeStructureCreateInput });
    await this.audit.record({
      userId: actorId,
      action: 'finance.fee-structure.create',
      entityType: 'FeeStructure',
      entityId: fee.id,
      meta: { code: dto.code, amount: dto.amount },
    });
    return fee;
  }

  async updateFeeStructure(id: string, dto: UpdateFeeStructureDto, actorId?: string) {
    const existing = await this.prisma.feeStructure.findUnique({ where: { id }, select: { id: true } });
    if (!existing) throw new NotFoundException('Fee structure not found');
    if (dto.code) {
      const clash = await this.prisma.feeStructure.findFirst({ where: { code: dto.code, id: { not: id } }, select: { id: true } });
      if (clash) throw new BadRequestException(`Another fee structure already uses the code ${dto.code}`);
    }
    // Invoices already issued keep their amounts; the change applies to fees billed from now on.
    const fee = await this.prisma.feeStructure.update({ where: { id }, data: dto });
    await this.audit.record({
      userId: actorId,
      action: 'finance.fee-structure.update',
      entityType: 'FeeStructure',
      entityId: id,
      meta: { ...dto },
    });
    return fee;
  }

  // ------------------------------------------------------------- Bulk billing

  /** Students registered for the semester (not withdrawn), narrowed by program and batch. */
  private async registeredStudents(f: { semesterId: string; programId?: string; batchId?: string; studentProfileIds?: string[] }) {
    // Registration, not course sign-up, is what makes a student owe the semester's fees.
    const registrations = await this.prisma.semesterEnrollment.findMany({
      where: {
        semesterId: f.semesterId,
        status: { not: 'WITHDRAWN' },
        studentProfile: {
          ...(f.programId ? { programId: f.programId } : {}),
          ...(f.batchId ? { batchId: f.batchId } : {}),
          ...(f.studentProfileIds?.length ? { id: { in: f.studentProfileIds } } : {}),
        },
      },
      include: { studentProfile: { include: { ...billableInclude, batch: { select: { name: true } } } } },
    });
    const studentMap = new Map<string, BillableStudent>();
    for (const r of registrations) studentMap.set(r.studentProfileId, r.studentProfile);
    return studentMap;
  }

  /** Who would be billed for a semester, and how much, without billing anyone. */
  async previewBulkBill(f: { semesterId: string; programId?: string; batchId?: string }) {
    const studentMap = await this.registeredStudents(f);
    const result = await this.billStudents(f.semesterId, studentMap, {}, true);
    return { registered: studentMap.size, ...result };
  }

  async bulkBillSemester(dto: BulkBillDto, actorId?: string) {
    const feeStructures = await this.prisma.feeStructure.findMany({ where: { active: true } });
    if (feeStructures.length === 0) throw new BadRequestException('No active fee structures configured');

    const studentMap = await this.registeredStudents(dto);
    if (studentMap.size === 0) {
      throw new BadRequestException('No students are registered for this semester. Register them in Semester registration first.');
    }

    const { billed, skipped } = await this.billStudents(dto.semesterId, studentMap, dto);

    await this.audit.record({
      userId: actorId,
      action: 'finance.invoice.bulk-bill',
      entityType: 'Semester',
      entityId: dto.semesterId,
      meta: { billed, skipped, programId: dto.programId, batchId: dto.batchId, chosen: dto.studentProfileIds?.length },
    });

    return { ok: true, billed, skipped, total: studentMap.size };
  }

  /** Bills the given students for a semester from the active fee structures. Students already billed are skipped. */
  private async billStudents(
    semesterId: string,
    studentMap: Map<string, BillableStudent>,
    opts: { dueDate?: string; installments?: number; intervalMonths?: number },
    dryRun = false,
  ) {
    // A student is "new" when they have no earlier semester registration; otherwise they are continuing.
    const feeStructures = await this.prisma.feeStructure.findMany({ where: { active: true } });
    const semester = await this.prisma.semester.findUnique({ where: { id: semesterId }, select: { academicYearId: true, number: true, startDate: true } });
    if (!semester) throw new BadRequestException('Semester not found');
    const returning = new Set(
      (
        await this.prisma.semesterEnrollment.findMany({
          where: { studentProfileId: { in: [...studentMap.keys()] }, status: { not: 'WITHDRAWN' }, semester: { startDate: { lt: semester.startDate } } },
          select: { studentProfileId: true },
          distinct: ['studentProfileId'],
        })
      ).map((r) => r.studentProfileId),
    );

    // Which fees each student has already been billed this semester (cancelled bills do not count).
    // Checked fee by fee: a student billed for one fee still gets any other fee that applies and is missing.
    const existingBills = await this.prisma.invoice.findMany({
      where: { semesterId, studentProfileId: { in: [...studentMap.keys()] }, feeStructureId: { not: null }, status: { not: 'CANCELLED' } },
      select: { studentProfileId: true, feeStructureId: true },
    });
    const billedFees = new Map<string, Set<string>>();
    for (const b of existingBills) {
      if (!billedFees.has(b.studentProfileId)) billedFees.set(b.studentProfileId, new Set());
      billedFees.get(b.studentProfileId)!.add(b.feeStructureId as string);
    }

    let billed = 0;
    let skipped = 0;
    let already = 0;
    let noFee = 0;
    const eligible: { id: string; studentId: string; name: string; program: string | null; batch: string | null; lines: { item: string; amount: number }[]; total: number }[] = [];
    const firstDue = opts.dueDate ? new Date(opts.dueDate) : null;
    const installmentCount = opts.installments ?? 1;
    const discounts = await this.prisma.discount.findMany({ where: { active: true } });

    for (const [studentProfileId, student] of studentMap) {
      const studentFacultyId = student.academicProgram?.department?.facultyId;

      // Find applicable fee structures for this student
      const matching = feeStructures.filter((fs) => {
        if (fs.applyTo === 'ALL') return true;
        if (fs.applyTo === 'PROGRAM' && fs.programId === student.programId) return true;
        if (fs.applyTo === 'FACULTY' && studentFacultyId && fs.facultyId === studentFacultyId) return true;
        if (fs.applyTo === 'DEPARTMENT' && student.academicProgram?.departmentId && fs.departmentId === student.academicProgram.departmentId) return true;
        if (fs.applyTo === 'CAMPUS' && fs.campusId === student.campusId) return true;
        if (fs.applyTo === 'YEAR_OF_STUDY' && fs.yearOfStudy === student.yearOfStudy) return true;
        return false;
      }).filter((fs) => {
        // Narrowing set on the fee: academic year, semester of the year, batch, new or continuing students.
        if (fs.academicYearId && fs.academicYearId !== semester.academicYearId) return false;
        if (fs.semesterNumber && fs.semesterNumber !== semester.number) return false;
        if (fs.batchId && fs.batchId !== student.batchId) return false;
        if (fs.studentType === 'NEW' && returning.has(studentProfileId)) return false;
        if (fs.studentType === 'CONTINUING' && !returning.has(studentProfileId)) return false;
        return true;
      });

      // Leave out the fees this student already has for the semester.
      const done = billedFees.get(studentProfileId);
      const applicable = matching.filter((fs) => !done?.has(fs.id));
      if (applicable.length === 0) {
        skipped++;
        if (matching.length > 0) already++;
        else noFee++;
        continue;
      }

      // FIXED-value discounts (e.g. a flat $200 off) and scholarship awards must only
      // be redeemed once per student per billing run, not re-applied in full against
      // every single fee line (that previously let a couple of flat discounts/awards
      // wipe out small fees entirely).
      const fixedDiscountRemaining = new Map<string, number>();
      for (const d of discounts) {
        if (d.type === 'FIXED') fixedDiscountRemaining.set(d.id, d.value);
      }
      const scholarshipRemaining = new Map<string, number>();
      for (const award of student.awards ?? []) {
        if (award.scholarship.status === 'ACTIVE') {
          scholarshipRemaining.set(award.id, award.amount);
        }
      }

      const lines: {
        feeStructureId: string;
        feeType: FeeType;
        item: string;
        description: string | null;
        amount: number;
        discountAmount: number;
        scholarshipAmount: number;
        netAmount: number;
      }[] = [];
      for (const fs of applicable) {
        const amount = fs.amount;

        // Apply applicable discounts
        let discountAmount = 0;
        for (const d of discounts) {
          let applies = d.applyTo === 'ALL';
          if (d.applyTo === 'PROGRAM' && d.programId === student.programId) applies = true;
          if (d.applyTo === 'FACULTY' && studentFacultyId && d.facultyId === studentFacultyId) applies = true;
          if (d.applyTo === 'DEPARTMENT' && student.academicProgram?.departmentId && d.departmentId === student.academicProgram.departmentId) applies = true;
          if (d.applyTo === 'CAMPUS' && d.campusId === student.campusId) applies = true;
          if (!applies) continue;
          if (d.type === 'PERCENTAGE') {
            discountAmount += (amount * d.value) / 100;
          } else {
            const remaining = fixedDiscountRemaining.get(d.id) ?? 0;
            const usable = Math.max(0, Math.min(remaining, amount - discountAmount));
            discountAmount += usable;
            fixedDiscountRemaining.set(d.id, remaining - usable);
          }
        }
        discountAmount = Math.min(discountAmount, amount);

        // Apply scholarships
        let scholarshipAmount = 0;
        for (const award of student.awards ?? []) {
          if (award.scholarship.status !== 'ACTIVE') continue;
          const remaining = scholarshipRemaining.get(award.id) ?? 0;
          const usable = Math.max(0, Math.min(remaining, amount - discountAmount - scholarshipAmount));
          scholarshipAmount += usable;
          scholarshipRemaining.set(award.id, remaining - usable);
        }
        scholarshipAmount = Math.min(scholarshipAmount, amount - discountAmount);

        const netAmount = Math.max(0, amount - discountAmount - scholarshipAmount);

        lines.push({
          feeStructureId: fs.id,
          feeType: fs.type as FeeType,
          item: fs.name,
          description: fs.description,
          amount,
          discountAmount,
          scholarshipAmount,
          netAmount,
        });
      }

      if (dryRun) {
        eligible.push({
          id: studentProfileId,
          studentId: student.studentId,
          name: `${student.user.firstName} ${student.user.lastName}`,
          program: student.academicProgram?.code ?? null,
          batch: (student as { batch?: { name: string } | null }).batch?.name ?? null,
          lines: lines.map((l) => ({ item: l.item, amount: l.netAmount })),
          total: Math.round(lines.reduce((t, l) => t + l.netAmount, 0) * 100) / 100,
        });
        continue;
      }

      // All fee lines of a student are saved together or not at all.
      await this.prisma.$transaction(async (tx) => {
        for (const line of lines) {
          const parts = installmentCount > 1 ? splitInstallments(line.netAmount, installmentCount, firstDue ?? new Date(), opts.intervalMonths ?? 1) : [];
          const dueDate = parts.length ? parts[parts.length - 1].dueDate : firstDue;
          await tx.invoice.create({
            data: {
              studentProfileId,
              semesterId,
              feeStructureId: line.feeStructureId,
              feeType: line.feeType,
              item: line.item,
              description: line.description,
              amount: line.netAmount,
              discountAmount: line.discountAmount,
              scholarshipAmount: line.scholarshipAmount,
              dueDate,
              status: this.computeStatus(line.netAmount, 0, dueDate, parts),
              installments: { create: parts.map((p, i) => ({ seq: i + 1, amount: p.amount, dueDate: p.dueDate })) },
            },
          });
        }
      });
      billed += lines.length;

      await this.notifyStudent(studentProfileId, 'FEES', 'Semester fees billed', 'Your tuition fees for this semester have been generated.', '/student/fees');
    }

    return { billed, skipped, alreadyBilled: already, noFee, eligible };
  }

  /**
   * Bills one student for a semester they have just been registered in. Does nothing when automatic
   * billing is off, no fee applies, or they were already billed.
   */
  async autoBill(studentProfileId: string, semesterId: string, actorId?: string) {
    const settings = await this.settings();
    if (!settings.autoBillOnRegistration) return { billed: 0 };
    const student = await this.prisma.studentProfile.findUnique({ where: { id: studentProfileId }, include: billableInclude });
    if (!student) return { billed: 0 };
    const { billed } = await this.billStudents(semesterId, new Map([[studentProfileId, student]]), {
      installments: settings.defaultInstallments,
      intervalMonths: 1,
      dueDate: await this.defaultDueDate(semesterId, settings.dueDaysAfterRegistration),
    });
    if (billed) {
      await this.audit.record({ userId: actorId, action: 'finance.invoice.auto-bill', entityType: 'Semester', entityId: semesterId, meta: { studentProfileId, billed } });
    }
    return { billed };
  }

  private async defaultDueDate(_semesterId: string, days: number) {
    return new Date(Date.now() + days * 86_400_000).toISOString();
  }

  // ------------------------------------------------------- Billing settings and events

  settings() {
    return this.prisma.financeSetting.upsert({ where: { id: 'default' }, update: {}, create: {} });
  }

  async updateSettings(dto: UpdateFinanceSettingsDto, actorId?: string) {
    const settings = await this.prisma.financeSetting.upsert({ where: { id: 'default' }, update: dto, create: dto });
    await this.audit.record({ userId: actorId, action: 'finance.settings.update', entityType: 'FinanceSetting', entityId: 'default', meta: { ...dto } });
    return settings;
  }

  /**
   * A student left a semester. Their unpaid invoices for it are cancelled. Invoices that already have
   * money paid are left for finance to decide (see withdrawalReview and refundInvoice).
   */
  async onWithdrawal(studentProfileId: string, semesterId: string, actorId?: string) {
    const settings = await this.settings();
    if (!settings.cancelOnWithdrawal) return { cancelled: 0, needsReview: 0 };
    const open = await this.prisma.invoice.findMany({
      where: { studentProfileId, semesterId, status: { notIn: ['CANCELLED', 'PAID'] } },
      select: { id: true, paidAmount: true },
    });
    const unpaid = open.filter((i) => i.paidAmount <= 0.004).map((i) => i.id);
    if (unpaid.length) {
      await this.prisma.invoice.updateMany({ where: { id: { in: unpaid } }, data: { status: 'CANCELLED' } });
      await this.audit.record({ userId: actorId, action: 'finance.invoice.cancel-on-withdrawal', entityType: 'Semester', entityId: semesterId, meta: { studentProfileId, cancelled: unpaid.length } });
    }
    const paid = await this.prisma.invoice.count({ where: { studentProfileId, semesterId, status: { not: 'CANCELLED' }, paidAmount: { gt: 0 } } });
    return { cancelled: unpaid.length, needsReview: paid };
  }

  /** Invoices of students who withdrew from the semester they were billed for, and still hold money. */
  async withdrawalReview() {
    const withdrawn = await this.prisma.semesterEnrollment.findMany({
      where: { status: 'WITHDRAWN' },
      select: { studentProfileId: true, semesterId: true, withdrawnAt: true },
    });
    if (!withdrawn.length) return [];
    const key = (s: string, m: string) => `${s}:${m}`;
    const when = new Map(withdrawn.map((w) => [key(w.studentProfileId, w.semesterId), w.withdrawnAt]));
    const invoices = await this.prisma.invoice.findMany({
      where: {
        status: { not: 'CANCELLED' },
        paidAmount: { gt: 0 },
        semesterId: { in: [...new Set(withdrawn.map((w) => w.semesterId))] },
        studentProfileId: { in: [...new Set(withdrawn.map((w) => w.studentProfileId))] },
      },
      include: { studentProfile: { include: { user: true } }, semester: { select: { name: true } } },
      orderBy: { createdAt: 'desc' },
    });
    return invoices
      .filter((i) => when.has(key(i.studentProfileId, i.semesterId!)))
      .map((i) => ({
        id: i.id,
        number: i.number,
        item: i.item,
        semester: i.semester?.name ?? null,
        amount: i.amount,
        paidAmount: i.paidAmount,
        withdrawnAt: when.get(key(i.studentProfileId, i.semesterId!)) ?? null,
        studentId: i.studentProfile.studentId,
        name: `${i.studentProfile.user.firstName} ${i.studentProfile.user.lastName}`,
      }));
  }

  /**
   * Cancels an invoice that has money paid on it. A share of the payment goes back to the student as
   * credit (refundable with the credit refund); the rest is kept. The payments themselves stay on record.
   */
  async refundInvoice(id: string, dto: RefundInvoiceDto, actorId?: string) {
    const invoice = await this.prisma.invoice.findUnique({ where: { id } });
    if (!invoice) throw new NotFoundException('Invoice not found');
    if (invoice.status === 'CANCELLED') throw new BadRequestException('This invoice is already cancelled');
    if (invoice.paidAmount <= 0.004) throw new BadRequestException('Nothing has been paid on this invoice. Cancel it instead.');
    const credit = Math.round(invoice.paidAmount * dto.refundPercent) / 100;
    await this.prisma.$transaction(async (tx) => {
      // Lock the row so two refunds cannot both pay out.
      await tx.$queryRaw`SELECT id FROM invoices WHERE id = ${id} FOR UPDATE`;
      const fresh = await tx.invoice.findUniqueOrThrow({ where: { id } });
      if (fresh.status === 'CANCELLED') throw new BadRequestException('This invoice is already cancelled');
      if (credit > 0) {
        await tx.studentCredit.create({
          data: {
            studentProfileId: fresh.studentProfileId,
            amount: credit,
            reason: `Refund of ${fresh.number} (${dto.refundPercent}%): ${dto.reason}`,
            invoiceId: id,
            createdBy: actorId,
          },
        });
      }
      await tx.invoice.update({ where: { id }, data: { status: 'CANCELLED' } });
    });
    await this.audit.record({
      userId: actorId,
      action: 'finance.invoice.refund',
      entityType: 'Invoice',
      entityId: id,
      meta: { paid: invoice.paidAmount, refundPercent: dto.refundPercent, credit, reason: dto.reason },
    });
    await this.notifyStudent(invoice.studentProfileId, 'FEES', `Invoice cancelled: ${invoice.item}`, credit > 0 ? `${credit.toFixed(2)} was added to your student credit.` : 'The invoice was cancelled.', '/student/fees');
    return { credit, kept: Math.round((invoice.paidAmount - credit) * 100) / 100 };
  }

  /**
   * A student changed program. For each semester they are registered in, unpaid fee invoices are cancelled
   * and issued again from the new program's fees. A semester where money was already paid is left alone
   * and reported, since the difference has to be settled by a person.
   */
  async onProgramChange(studentProfileId: string, actorId?: string) {
    const settings = await this.settings();
    if (!settings.rebillOnProgramChange) return { rebilled: 0, cancelled: 0, needsReview: 0 };
    const registered = await this.prisma.semesterEnrollment.findMany({
      where: { studentProfileId, status: 'ENROLLED' },
      select: { semesterId: true },
    });
    let cancelled = 0;
    let rebilled = 0;
    let needsReview = 0;
    for (const { semesterId } of registered) {
      const fees = await this.prisma.invoice.findMany({
        where: { studentProfileId, semesterId, feeStructureId: { not: null }, status: { not: 'CANCELLED' } },
        include: { installments: { orderBy: { seq: 'asc' } } },
      });
      if (!fees.length) continue;
      if (fees.some((f) => f.paidAmount > 0.004)) { needsReview++; continue; }
      const first = fees[0];
      await this.prisma.invoice.updateMany({ where: { id: { in: fees.map((f) => f.id) } }, data: { status: 'CANCELLED' } });
      cancelled += fees.length;
      const student = await this.prisma.studentProfile.findUnique({ where: { id: studentProfileId }, include: billableInclude });
      if (!student) continue;
      const result = await this.billStudents(semesterId, new Map([[studentProfileId, student]]), {
        dueDate: (first.installments[0]?.dueDate ?? first.dueDate)?.toISOString(),
        installments: first.installments.length || 1,
        intervalMonths: 1,
      });
      rebilled += result.billed;
    }
    if (cancelled || needsReview) {
      await this.audit.record({ userId: actorId, action: 'finance.invoice.program-change', entityType: 'StudentProfile', entityId: studentProfileId, meta: { cancelled, rebilled, needsReview } });
    }
    return { rebilled, cancelled, needsReview };
  }

  // ------------------------------------------------------------- Scholarships

  async listScholarships(params: { type?: string; status?: string; search?: string } = {}) {
    const where: Prisma.ScholarshipWhereInput = {};
    if (params.type) where.type = params.type as never;
    if (params.status) where.status = params.status as never;
    if (params.search) {
      where.OR = [
        { name: { contains: params.search, mode: 'insensitive' } },
        { code: { contains: params.search, mode: 'insensitive' } },
      ];
    }
    return this.prisma.scholarship.findMany({
      where,
      include: { _count: { select: { awards: true } } },
      orderBy: { createdAt: 'desc' },
    });
  }

  async createScholarship(dto: CreateScholarshipDto, actorId?: string) {
    const s = await this.prisma.scholarship.create({
      data: {
        code: dto.code,
        name: dto.name,
        type: dto.type,
        description: dto.description,
        amount: dto.amount,
        expiresAt: dto.expiresAt ? new Date(dto.expiresAt) : undefined,
      },
    });
    await this.audit.record({
      userId: actorId,
      action: 'finance.scholarship.create',
      entityType: 'Scholarship',
      entityId: s.id,
      meta: { code: dto.code },
    });
    return s;
  }

  async updateScholarship(id: string, dto: UpdateScholarshipDto, actorId?: string) {
    const s = await this.prisma.scholarship.update({
      where: { id },
      data: {
        name: dto.name,
        description: dto.description,
        amount: dto.amount,
        expiresAt: dto.expiresAt ? new Date(dto.expiresAt) : undefined,
        status: dto.status ? (dto.status as never) : undefined,
      },
    });
    await this.audit.record({
      userId: actorId,
      action: 'finance.scholarship.update',
      entityType: 'Scholarship',
      entityId: id,
    });
    return s;
  }

  async listAwards(params: { scholarshipId?: string; studentProfileId?: string } = {}) {
    return this.prisma.studentAward.findMany({
      where: {
        scholarshipId: params.scholarshipId,
        studentProfileId: params.studentProfileId,
      },
      include: {
        studentProfile: { include: { user: true } },
        scholarship: true,
      },
      orderBy: { awardedAt: 'desc' },
    });
  }

  async createAward(scholarshipId: string, dto: CreateAwardDto, actorId?: string) {
    const scholarship = await this.prisma.scholarship.findUnique({ where: { id: scholarshipId } });
    if (!scholarship) throw new NotFoundException('Scholarship not found');
    if (scholarship.status !== 'ACTIVE') throw new BadRequestException('Scholarship is not active');

    const student = await this.prisma.studentProfile.findUnique({ where: { id: dto.studentProfileId } });
    if (!student) throw new BadRequestException('Student not found');

    const amount = dto.amount ?? scholarship.amount;
    const award = await this.prisma.studentAward.upsert({
      where: {
        studentProfileId_scholarshipId: { studentProfileId: dto.studentProfileId, scholarshipId },
      },
      update: { amount, status: 'ACTIVE', expiresAt: dto.expiresAt ? new Date(dto.expiresAt) : undefined },
      create: {
        studentProfileId: dto.studentProfileId,
        scholarshipId,
        amount,
        status: 'ACTIVE',
        expiresAt: dto.expiresAt ? new Date(dto.expiresAt) : undefined,
      },
    });
    await this.audit.record({
      userId: actorId,
      action: 'finance.award.create',
      entityType: 'StudentAward',
      entityId: award.id,
      meta: { studentId: student.studentId, scholarshipId, amount },
    });
    return award;
  }

  // --------------------------------------------------------------- Discounts

  async listDiscounts(params: { type?: string; active?: string; search?: string } = {}) {
    const where: Prisma.DiscountWhereInput = {};
    if (params.type) where.type = params.type as never;
    if (params.active !== undefined) where.active = params.active === 'true';
    if (params.search) {
      where.OR = [
        { name: { contains: params.search, mode: 'insensitive' } },
        { code: { contains: params.search, mode: 'insensitive' } },
      ];
    }
    return this.prisma.discount.findMany({
      where,
      include: { program: true, faculty: true, department: true, campus: true },
      orderBy: { createdAt: 'desc' },
    });
  }

  async createDiscount(dto: CreateDiscountDto, actorId?: string) {
    const d = await this.prisma.discount.create({ data: dto as Prisma.DiscountCreateInput });
    await this.audit.record({
      userId: actorId,
      action: 'finance.discount.create',
      entityType: 'Discount',
      entityId: d.id,
      meta: { code: dto.code, type: dto.type, value: dto.value },
    });
    return d;
  }

  async updateDiscount(id: string, dto: UpdateDiscountDto, actorId?: string) {
    const d = await this.prisma.discount.update({ where: { id }, data: dto });
    await this.audit.record({
      userId: actorId,
      action: 'finance.discount.update',
      entityType: 'Discount',
      entityId: id,
    });
    return d;
  }

  // ---------------------------------------------------------------- Expenses

  async listExpenses(params: { category?: string; status?: string; page?: number; limit?: number } = {}) {
    const page = Math.max(params.page ?? 1, 1);
    const limit = Math.min(Math.max(params.limit ?? 50, 1), 500);
    const where: Prisma.ExpenseWhereInput = {};
    if (params.category) where.category = params.category as never;
    if (params.status) where.status = params.status as never;

    const [total, data] = await this.prisma.$transaction([
      this.prisma.expense.count({ where }),
      this.prisma.expense.findMany({ where, orderBy: { createdAt: 'desc' }, skip: (page - 1) * limit, take: limit }),
    ]);
    return { data, meta: { page, limit, total, totalPages: Math.ceil(total / limit) } };
  }

  async createExpense(dto: CreateExpenseDto, actorId?: string) {
    const e = await this.prisma.expense.create({
      data: {
        category: dto.category,
        description: dto.description,
        amount: dto.amount,
        vendor: dto.vendor,
        reference: dto.reference,
        paidAt: dto.paidAt ? new Date(dto.paidAt) : undefined,
        recordedBy: actorId,
      },
    });
    await this.audit.record({
      userId: actorId,
      action: 'finance.expense.create',
      entityType: 'Expense',
      entityId: e.id,
      meta: { category: dto.category, amount: dto.amount },
    });
    return e;
  }

  async updateExpense(id: string, dto: UpdateExpenseDto, actorId?: string) {
    const existing = await this.prisma.expense.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Expense not found');

    const status = dto.status ?? existing.status;
    const data: Prisma.ExpenseUpdateInput = {
      category: dto.category,
      description: dto.description,
      amount: dto.amount,
      vendor: dto.vendor,
      reference: dto.reference,
      paidAt: dto.paidAt ? new Date(dto.paidAt) : undefined,
      status,
      approvedBy: status === ExpenseStatus.APPROVED || status === ExpenseStatus.PAID ? actorId : existing.approvedBy,
      approvedAt: status === ExpenseStatus.APPROVED || status === ExpenseStatus.PAID ? new Date() : existing.approvedAt,
    };

    const e = await this.prisma.expense.update({ where: { id }, data });
    await this.audit.record({
      userId: actorId,
      action: 'finance.expense.update',
      entityType: 'Expense',
      entityId: id,
      meta: { status },
    });
    return e;
  }

  // ----------------------------------------------------------------- Payroll

  async listEmployees(params: { search?: string; active?: string } = {}) {
    const where: Prisma.EmployeeWhereInput = {};
    if (params.active !== undefined) where.active = params.active === 'true';
    if (params.search) {
      where.OR = [
        { firstName: { contains: params.search, mode: 'insensitive' } },
        { lastName: { contains: params.search, mode: 'insensitive' } },
        { employeeId: { contains: params.search, mode: 'insensitive' } },
        { designation: { contains: params.search, mode: 'insensitive' } },
      ];
    }
    return this.prisma.employee.findMany({ where, include: { campus: true }, orderBy: { createdAt: 'desc' } });
  }

  async createEmployee(dto: CreateEmployeeDto, actorId?: string) {
    const e = await this.prisma.employee.create({ data: dto as Prisma.EmployeeCreateInput });
    await this.audit.record({
      userId: actorId,
      action: 'finance.employee.create',
      entityType: 'Employee',
      entityId: e.id,
      meta: { employeeId: dto.employeeId },
    });
    return e;
  }

  async updateEmployee(id: string, dto: UpdateEmployeeDto, actorId?: string) {
    const e = await this.prisma.employee.update({ where: { id }, data: dto });
    await this.audit.record({
      userId: actorId,
      action: 'finance.employee.update',
      entityType: 'Employee',
      entityId: id,
    });
    return e;
  }

  async listPayrollRuns() {
    return this.prisma.payrollRun.findMany({
      include: { _count: { select: { items: true } } },
      orderBy: { period: 'desc' },
    });
  }

  async getPayrollRun(id: string) {
    const run = await this.prisma.payrollRun.findUnique({
      where: { id },
      include: { items: { include: { employee: { include: { campus: true } } }, orderBy: { employee: { lastName: 'asc' } } } },
    });
    if (!run) throw new NotFoundException('Payroll run not found');
    return run;
  }

  async createPayrollRun(dto: CreatePayrollRunDto, actorId?: string) {
    const employees = await this.prisma.employee.findMany({ where: { active: true } });
    if (employees.length === 0) throw new BadRequestException('No active employees configured');

    const run = await this.prisma.payrollRun.create({
      data: {
        title: dto.title,
        period: dto.period,
        startDate: dto.startDate ? new Date(dto.startDate) : undefined,
        endDate: dto.endDate ? new Date(dto.endDate) : undefined,
        status: 'DRAFT',
        processedBy: actorId,
        items: {
          create: employees.map((emp) => ({
            employeeId: emp.id,
            basicPay: emp.baseSalary,
            allowances: 0,
            deductions: 0,
            netPay: emp.baseSalary,
          })),
        },
      },
      include: { _count: { select: { items: true } } },
    });
    await this.audit.record({
      userId: actorId,
      action: 'finance.payroll.create',
      entityType: 'PayrollRun',
      entityId: run.id,
      meta: { period: dto.period },
    });
    return run;
  }

  async updatePayrollRun(id: string, dto: UpdatePayrollRunDto, actorId?: string) {
    const run = await this.prisma.payrollRun.update({
      where: { id },
      data: {
        title: dto.title,
        period: dto.period,
        startDate: dto.startDate ? new Date(dto.startDate) : undefined,
        endDate: dto.endDate ? new Date(dto.endDate) : undefined,
        status: dto.status,
      },
    });
    await this.audit.record({
      userId: actorId,
      action: 'finance.payroll.update',
      entityType: 'PayrollRun',
      entityId: id,
      meta: dto.status ? { status: dto.status } : undefined,
    });
    return run;
  }

  async processPayrollRun(id: string, actorId?: string) {
    const run = await this.getPayrollRun(id);
    if (run.status !== 'DRAFT') throw new BadRequestException('Only draft runs can be processed');

    const totals = run.items.reduce(
      (acc, it) => ({
        gross: acc.gross + it.basicPay + it.allowances,
        deductions: acc.deductions + it.deductions,
        net: acc.net + it.netPay,
      }),
      { gross: 0, deductions: 0, net: 0 },
    );

    const processed = await this.prisma.payrollRun.update({
      where: { id },
      data: {
        status: 'PROCESSED',
        totalGross: totals.gross,
        totalDeductions: totals.deductions,
        totalNet: totals.net,
        processedBy: actorId,
        processedAt: new Date(),
      },
    });
    await this.audit.record({
      userId: actorId,
      action: 'finance.payroll.process',
      entityType: 'PayrollRun',
      entityId: id,
      meta: totals,
    });
    return processed;
  }

  async payPayrollRun(id: string, actorId?: string) {
    const run = await this.getPayrollRun(id);
    if (run.status !== 'PROCESSED') throw new BadRequestException('Run must be processed before payment');

    await this.prisma.$transaction([
      this.prisma.payrollItem.updateMany({
        where: { payrollRunId: id },
        data: { status: 'PAID', paidAt: new Date() },
      }),
      this.prisma.payrollRun.update({
        where: { id },
        data: { status: 'PAID', paidAt: new Date() },
      }),
    ]);
    await this.audit.record({
      userId: actorId,
      action: 'finance.payroll.pay',
      entityType: 'PayrollRun',
      entityId: id,
      meta: { totalNet: run.totalNet },
    });
    return this.getPayrollRun(id);
  }

  async cancelPayrollRun(id: string, actorId?: string) {
    const run = await this.getPayrollRun(id);
    if (run.status === 'PAID') throw new BadRequestException('Cannot cancel a paid run');
    const cancelled = await this.prisma.payrollRun.update({
      where: { id },
      data: { status: 'CANCELLED' },
    });
    await this.audit.record({
      userId: actorId,
      action: 'finance.payroll.cancel',
      entityType: 'PayrollRun',
      entityId: id,
    });
    return cancelled;
  }

  async updatePayrollItem(runId: string, itemId: string, dto: PayrollItemDto) {
    const run = await this.getPayrollRun(runId);
    if (run.status !== 'DRAFT' && run.status !== 'PROCESSED') {
      throw new BadRequestException('Item editing is only allowed for draft or processed runs');
    }
    const item = run.items.find((i) => i.id === itemId);
    if (!item) throw new NotFoundException('Payroll item not found');

    const basicPay = dto.basicPay ?? item.basicPay;
    const allowances = dto.allowances ?? item.allowances;
    const deductions = dto.deductions ?? item.deductions;

    const updatedItem = await this.prisma.payrollItem.update({
      where: { id: itemId },
      data: { basicPay, allowances, deductions, netPay: basicPay + allowances - deductions },
    });

    const totals = await this.recomputeRunTotals(runId);
    if (run.status === 'PROCESSED') {
      await this.prisma.payrollRun.update({
        where: { id: runId },
        data: { totalGross: totals.gross, totalDeductions: totals.deductions, totalNet: totals.net },
      });
    }
    return updatedItem;
  }

  private async recomputeRunTotals(runId: string) {
    const items = await this.prisma.payrollItem.findMany({ where: { payrollRunId: runId } });
    return items.reduce(
      (acc, it) => ({
        gross: acc.gross + it.basicPay + it.allowances,
        deductions: acc.deductions + it.deductions,
        net: acc.net + it.netPay,
      }),
      { gross: 0, deductions: 0, net: 0 },
    );
  }

  // ----------------------------------------------------------------- Summary

  async summary() {
    const active: Prisma.InvoiceWhereInput = { status: { not: 'CANCELLED' } };
    const [billedAgg, collectedAgg, totalInvoices, overdueCount, paidCount, pendingCount, partialCount, recentPayments] =
      await this.prisma.$transaction([
        this.prisma.invoice.aggregate({ where: active, _sum: { amount: true } }),
        this.prisma.invoice.aggregate({ where: active, _sum: { paidAmount: true } }),
        this.prisma.invoice.count({ where: active }),
        this.prisma.invoice.count({ where: { status: 'OVERDUE' } }),
        this.prisma.invoice.count({ where: { status: 'PAID' } }),
        this.prisma.invoice.count({ where: { status: 'PENDING' } }),
        this.prisma.invoice.count({ where: { status: 'PARTIALLY_PAID' } }),
        this.prisma.payment.findMany({
          take: 10,
          orderBy: { paidAt: 'desc' },
          include: { invoice: { include: { studentProfile: { include: { user: true } } } } },
        }),
      ]);

    const totalBilled = billedAgg._sum.amount ?? 0;
    const totalCollected = collectedAgg._sum.paidAmount ?? 0;

    return {
      totalBilled,
      totalCollected,
      totalOutstanding: totalBilled - totalCollected,
      totalInvoices,
      overdueCount,
      paidCount,
      pendingCount,
      partialCount,
      recentPayments,
    };
  }

  // ------------------------------------------------------------------ Reports

  async revenueByFeeType() {
    const invoices = await this.prisma.invoice.findMany({
      where: { status: { not: 'CANCELLED' } },
      select: { feeType: true, amount: true, paidAmount: true },
    });
    const byType = new Map<FeeType, { billed: number; collected: number }>();
    for (const inv of invoices) {
      const key = inv.feeType ?? FeeType.TUITION;
      const row = byType.get(key) ?? { billed: 0, collected: 0 };
      row.billed += inv.amount;
      row.collected += inv.paidAmount;
      byType.set(key, row);
    }
    const rows = [...byType.entries()].map(([type, v]) => ({
      feeType: type,
      billed: Number(v.billed.toFixed(2)),
      collected: Number(v.collected.toFixed(2)),
      outstanding: Number((v.billed - v.collected).toFixed(2)),
    }));
    return { totalBilled: rows.reduce((a, r) => a + r.billed, 0), rows };
  }

  async expenseByCategory() {
    const expenses = await this.prisma.expense.findMany({ select: { category: true, amount: true, status: true } });
    const byCat = new Map<string, { budgeted: number; paid: number }>();
    for (const e of expenses) {
      const row = byCat.get(e.category) ?? { budgeted: 0, paid: 0 };
      row.budgeted += e.amount;
      if (e.status === ExpenseStatus.PAID) row.paid += e.amount;
      byCat.set(e.category, row);
    }
    const rows = [...byCat.entries()].map(([category, v]) => ({
      category,
      budgeted: Number(v.budgeted.toFixed(2)),
      paid: Number(v.paid.toFixed(2)),
      pending: Number((v.budgeted - v.paid).toFixed(2)),
    }));
    const totals = rows.reduce(
      (acc, r) => ({ budgeted: acc.budgeted + r.budgeted, paid: acc.paid + r.paid }),
      { budgeted: 0, paid: 0 },
    );
    return { ...totals, rows };
  }

  async payrollSummary() {
    const runs = await this.prisma.payrollRun.findMany({
      select: { totalGross: true, totalDeductions: true, totalNet: true, status: true },
    });
    const paidRuns = runs.filter((r) => r.status === 'PAID');
    return {
      totalRuns: runs.length,
      paidRuns: paidRuns.length,
      totalGross: runs.reduce((a, r) => a + r.totalGross, 0),
      totalDeductions: runs.reduce((a, r) => a + r.totalDeductions, 0),
      totalNet: runs.reduce((a, r) => a + r.totalNet, 0),
      paidNet: paidRuns.reduce((a, r) => a + r.totalNet, 0),
    };
  }

  async financialReports() {
    const [summary, revenue, expenses, payroll, billingStats, discounts, scholarships] = await Promise.all([
      this.summary(),
      this.revenueByFeeType(),
      this.expenseByCategory(),
      this.payrollSummary(),
      this.prisma.invoice.aggregate({
        where: { status: { not: 'CANCELLED' } },
        _sum: { amount: true, discountAmount: true, scholarshipAmount: true, paidAmount: true },
      }),
      this.prisma.discount.count({ where: { active: true } }),
      this.prisma.scholarship.count({ where: { status: 'ACTIVE' } }),
    ]);

    return {
      summary,
      revenue,
      expenses,
      payroll,
      billing: {
        billed: (billingStats._sum.amount ?? 0) + (billingStats._sum.discountAmount ?? 0) + (billingStats._sum.scholarshipAmount ?? 0),
        discounts: billingStats._sum.discountAmount ?? 0,
        scholarships: billingStats._sum.scholarshipAmount ?? 0,
        net: billingStats._sum.amount ?? 0,
        collected: billingStats._sum.paidAmount ?? 0,
      },
      activeDiscounts: discounts,
      activeScholarships: scholarships,
      netIncome: Number(((summary.totalCollected ?? 0) - (expenses as { paid: number }).paid).toFixed(2)),
    };
  }

  // ----------------------------------------------------------------- Helpers

  private async notifyStudent(
    studentProfileId: string,
    type: 'FEES' | 'GENERAL' | 'ACADEMIC' | 'SCHEDULE' | 'RESULT',
    title: string,
    message: string,
    link: string,
  ) {
    try {
      await this.prisma.studentNotification.create({
        data: { studentProfileId, type: type as never, title, message, link },
      });
    } catch {
      /* notification is best-effort */
    }
  }

  private computeStatus(amount: number, paid: number, dueDate: Date | null, installments?: InstallmentLike[]): InvoiceStatus {
    if (paid >= amount) return 'PAID';
    if (paid > 0) return 'PARTIALLY_PAID';
    if (dueByNow(amount, dueDate, installments) > 0) return 'OVERDUE';
    return 'PENDING';
  }

  /** Status of an invoice that may be paid in installments. */
  private async statusIn(db: Prisma.TransactionClient | PrismaService, invoiceId: string, amount: number, paid: number, dueDate: Date | null) {
    const parts = await db.invoiceInstallment.findMany({ where: { invoiceId }, select: { amount: true, dueDate: true } });
    return this.computeStatus(amount, paid, dueDate, parts);
  }

  /** Splits an invoice into installments, or puts it back to one payment. Payments fill the oldest installment first. */
  async setInstallments(invoiceId: string, dto: SplitInvoiceDto, actorId?: string) {
    const invoice = await this.prisma.invoice.findUnique({ where: { id: invoiceId } });
    if (!invoice) throw new NotFoundException('Invoice not found');
    if (invoice.status === 'CANCELLED' || invoice.status === 'PAID') throw new BadRequestException('Only an unpaid invoice can be split');
    const first = new Date(dto.firstDueDate);
    const parts = dto.installments > 1 ? splitInstallments(invoice.amount, dto.installments, first, dto.intervalMonths ?? 1) : [];
    const dueDate = parts.length ? parts[parts.length - 1].dueDate : first;
    await this.prisma.$transaction(async (tx) => {
      await tx.invoiceInstallment.deleteMany({ where: { invoiceId } });
      if (parts.length) await tx.invoiceInstallment.createMany({ data: parts.map((p, i) => ({ invoiceId, seq: i + 1, amount: p.amount, dueDate: p.dueDate })) });
      await tx.invoice.update({ where: { id: invoiceId }, data: { dueDate, status: this.computeStatus(invoice.amount, invoice.paidAmount, dueDate, parts) } });
    });
    await this.audit.record({ userId: actorId, action: 'finance.invoice.installments', entityType: 'Invoice', entityId: invoiceId, meta: { installments: dto.installments } });
    return this.getInvoice(invoiceId);
  }
}