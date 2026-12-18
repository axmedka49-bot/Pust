import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsBoolean,
  IsDateString,
  IsEnum,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  Min,
  MinLength,
} from 'class-validator';
import {
  DiscountType,
  ExpenseCategory,
  ExpenseStatus,
  FeeApplyTo,
  FeeStudentType,
  FeeType,
  InvoiceStatus,
  PaymentMethod,
  PayrollStatus,
  ScholarshipType,
} from '@prisma/client';

export class CreateInvoiceDto {
  @ApiProperty({ description: 'Student profile ID' })
  @IsString()
  studentProfileId: string;

  @ApiProperty({ example: 'Tuition Fee' })
  @IsString()
  item: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty({ example: 45000 })
  @IsNumber()
  @Min(0.01)
  amount: number;

  @ApiPropertyOptional({ enum: FeeType })
  @IsOptional()
  @IsEnum(FeeType)
  feeType?: FeeType;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  dueDate?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  semesterId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  feeStructureId?: string;

  @ApiPropertyOptional({ description: 'Discount taken off the amount' })
  @IsOptional()
  @IsString()
  discountId?: string;

  @ApiPropertyOptional({ description: "The student's scholarship award taken off the amount" })
  @IsOptional()
  @IsString()
  scholarshipId?: string;

  @ApiPropertyOptional({ description: 'Pay in this many installments (1 = a single payment)' })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(12)
  installments?: number;

  @ApiPropertyOptional({ description: 'Months between installments', default: 1 })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(12)
  intervalMonths?: number;
}

export class SplitInvoiceDto {
  @ApiProperty({ description: 'Number of installments (1 puts it back to a single payment)' })
  @IsInt()
  @Min(1)
  @Max(12)
  installments: number;

  @ApiProperty({ description: 'Due date of the first installment' })
  @IsDateString()
  firstDueDate: string;

  @ApiPropertyOptional({ default: 1 })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(12)
  intervalMonths?: number;
}

export class ReversePaymentDto {
  @ApiProperty({ example: 'Recorded against the wrong student' })
  @IsString()
  @MinLength(3)
  reason: string;
}

export class ApplyCreditDto {
  @ApiPropertyOptional({ description: 'Defaults to as much credit as the invoice can take' })
  @IsOptional()
  @IsNumber()
  @Min(0.01)
  amount?: number;
}

export class RefundCreditDto {
  @ApiProperty()
  @IsNumber()
  @Min(0.01)
  amount: number;

  @ApiProperty({ example: 'Withdrew before the semester started' })
  @IsString()
  @MinLength(3)
  reason: string;
}

export class RecordPaymentDto {
  @ApiProperty({ example: 20000 })
  @IsNumber()
  @Min(0.01)
  amount: number;

  @ApiPropertyOptional({ enum: PaymentMethod, default: PaymentMethod.CARD })
  @IsOptional()
  @IsEnum(PaymentMethod)
  method?: PaymentMethod;

  @ApiPropertyOptional({ example: 'TXN-12345' })
  @IsOptional()
  @IsString()
  ref?: string;
}

// ------------------------------------------------------------- Fee structure

/** Narrowing on top of applyTo: which year, semester, batch or kind of student a fee is charged to. */
export class FeeScopeFields {
  @ApiPropertyOptional({ description: 'Only charged in semesters of this academic year' })
  @IsOptional()
  @IsString()
  academicYearId?: string;

  @ApiPropertyOptional({ description: 'Only charged in this semester of the year (1 = first)' })
  @IsOptional()
  @IsInt()
  @Min(1)
  semesterNumber?: number;

  @ApiPropertyOptional({ description: 'Only charged to students of this batch' })
  @IsOptional()
  @IsString()
  batchId?: string;

  @ApiPropertyOptional({ enum: FeeStudentType, default: FeeStudentType.ALL })
  @IsOptional()
  @IsEnum(FeeStudentType)
  studentType?: FeeStudentType;
}

export class CreateFeeStructureDto extends FeeScopeFields {
  @ApiProperty({ example: 'TUITION-BSC-CS' })
  @IsString()
  code: string;

  @ApiProperty({ example: 'Tuition Fee' })
  @IsString()
  name: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional({ enum: FeeType, default: FeeType.TUITION })
  @IsOptional()
  @IsEnum(FeeType)
  type?: FeeType;

  @ApiProperty({ example: 45000 })
  @IsNumber()
  @Min(0)
  amount: number;

  @ApiPropertyOptional({ default: 'PER_SEMESTER' })
  @IsOptional()
  @IsString()
  frequency?: string;

  @ApiPropertyOptional({ enum: FeeApplyTo, default: FeeApplyTo.ALL })
  @IsOptional()
  @IsEnum(FeeApplyTo)
  applyTo?: FeeApplyTo;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  programId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  facultyId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  departmentId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  campusId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  yearOfStudy?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  active?: boolean;
}

export class UpdateFeeStructureDto extends FeeScopeFields {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  code?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional({ enum: FeeType })
  @IsOptional()
  @IsEnum(FeeType)
  type?: FeeType;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  amount?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  frequency?: string;

  @ApiPropertyOptional({ enum: FeeApplyTo })
  @IsOptional()
  @IsEnum(FeeApplyTo)
  applyTo?: FeeApplyTo;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  programId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  facultyId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  departmentId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  campusId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  yearOfStudy?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  active?: boolean;
}

// ------------------------------------------------------------------ Tuition

// --------------------------------------------------------------- Scholarships

export class CreateScholarshipDto {
  @ApiProperty({ example: 'SCH-MERIT-001' })
  @IsString()
  code: string;

  @ApiProperty()
  @IsString()
  name: string;

  @ApiPropertyOptional({ enum: ScholarshipType, default: ScholarshipType.MERIT })
  @IsOptional()
  @IsEnum(ScholarshipType)
  type?: ScholarshipType;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty({ example: 10000 })
  @IsNumber()
  @Min(0)
  amount: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  expiresAt?: string;
}

export class UpdateScholarshipDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  amount?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  expiresAt?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  status?: string;
}

export class CreateAwardDto {
  @ApiProperty()
  @IsString()
  studentProfileId: string;

  @ApiProperty({ example: 10000 })
  @IsNumber()
  @Min(0)
  amount: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  expiresAt?: string;
}

// ----------------------------------------------------------------- Discounts

export class CreateDiscountDto {
  @ApiProperty({ example: 'SIBLING-10' })
  @IsString()
  code: string;

  @ApiProperty()
  @IsString()
  name: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional({ enum: DiscountType, default: DiscountType.PERCENTAGE })
  @IsOptional()
  @IsEnum(DiscountType)
  type?: DiscountType;

  @ApiProperty({ example: 10 })
  @IsNumber()
  @Min(0)
  value: number;

  @ApiPropertyOptional({ enum: FeeApplyTo, default: FeeApplyTo.ALL })
  @IsOptional()
  @IsEnum(FeeApplyTo)
  applyTo?: FeeApplyTo;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  programId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  facultyId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  departmentId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  campusId?: string;
}

export class UpdateDiscountDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional({ enum: DiscountType })
  @IsOptional()
  @IsEnum(DiscountType)
  type?: DiscountType;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  value?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  applyTo?: FeeApplyTo;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  programId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  facultyId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  departmentId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  campusId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  active?: boolean;
}

// ------------------------------------------------------------------ Expenses

export class CreateExpenseDto {
  @ApiPropertyOptional({ enum: ExpenseCategory, default: ExpenseCategory.OTHER })
  @IsOptional()
  @IsEnum(ExpenseCategory)
  category?: ExpenseCategory;

  @ApiProperty()
  @IsString()
  description: string;

  @ApiProperty({ example: 2500 })
  @IsNumber()
  @Min(0.01)
  amount: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  vendor?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  reference?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  paidAt?: string;
}

export class ExpenseStatusDto {
  @ApiProperty({ enum: ExpenseStatus })
  @IsEnum(ExpenseStatus)
  status: ExpenseStatus;
}

export class UpdateExpenseDto {
  @ApiPropertyOptional({ enum: ExpenseCategory })
  @IsOptional()
  @IsEnum(ExpenseCategory)
  category?: ExpenseCategory;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0.01)
  amount?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  vendor?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  reference?: string;

  @ApiPropertyOptional({ enum: ExpenseStatus })
  @IsOptional()
  @IsEnum(ExpenseStatus)
  status?: ExpenseStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  paidAt?: string;
}

// ------------------------------------------------------------------ Payroll

export class CreateEmployeeDto {
  @ApiProperty({ example: 'EMP-001' })
  @IsString()
  employeeId: string;

  @ApiProperty()
  @IsString()
  firstName: string;

  @ApiProperty()
  @IsString()
  lastName: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  email?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  phone?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  designation?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  department?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  campusId?: string;

  @ApiPropertyOptional({ example: 50000 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  baseSalary?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  bankName?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  bankAccount?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  bankBranch?: string;
}

export class UpdateEmployeeDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  firstName?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  lastName?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  email?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  phone?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  designation?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  department?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  campusId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  baseSalary?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  bankName?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  bankAccount?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  bankBranch?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  active?: boolean;
}

export class CreatePayrollRunDto {
  @ApiProperty({ example: 'August 2026' })
  @IsString()
  title: string;

  @ApiProperty({ example: '2026-08' })
  @IsString()
  period: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  startDate?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  endDate?: string;
}

export class PayrollItemDto {
  @ApiProperty()
  @IsString()
  employeeId: string;

  @ApiPropertyOptional({ example: 50000 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  basicPay?: number;

  @ApiPropertyOptional({ example: 0 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  allowances?: number;

  @ApiPropertyOptional({ example: 0 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  deductions?: number;
}

export class UpdatePayrollRunDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  title?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  period?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  startDate?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  endDate?: string;

  @ApiPropertyOptional({ enum: PayrollStatus })
  @IsOptional()
  @IsEnum(PayrollStatus)
  status?: PayrollStatus;
}

export class BulkBillDto {
  @ApiProperty({ description: 'Semester to bill for' })
  @IsString()
  semesterId: string;

  @ApiPropertyOptional({ description: 'Filter by program (optional)' })
  @IsOptional()
  @IsString()
  programId?: string;

  @ApiPropertyOptional({ description: 'Filter by batch (optional)' })
  @IsOptional()
  @IsString()
  batchId?: string;

  @ApiPropertyOptional({ description: 'Bill only these students (default: everyone eligible)', type: [String] })
  @IsOptional()
  @IsString({ each: true })
  studentProfileIds?: string[];

  @ApiPropertyOptional({ description: 'Due date for generated invoices (first installment when split)' })
  @IsOptional()
  @IsDateString()
  dueDate?: string;

  @ApiPropertyOptional({ description: 'Pay in this many installments (1 = a single payment)' })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(12)
  installments?: number;

  @ApiPropertyOptional({ description: 'Months between installments', default: 1 })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(12)
  intervalMonths?: number;
}

export class RefundInvoiceDto {
  @ApiProperty({ description: 'Share of the amount paid that goes back to the student as credit', example: 50 })
  @IsNumber()
  @Min(0)
  @Max(100)
  refundPercent: number;

  @ApiProperty({ example: 'Withdrew in week 2' })
  @IsString()
  @MinLength(3)
  reason: string;
}

export class UpdateFinanceSettingsDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  autoBillOnRegistration?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(12)
  defaultInstallments?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(365)
  dueDaysAfterRegistration?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  cancelOnWithdrawal?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  rebillOnProgramChange?: boolean;
}
