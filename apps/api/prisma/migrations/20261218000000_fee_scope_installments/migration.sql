-- CreateEnum
CREATE TYPE "FeeStudentType" AS ENUM ('ALL', 'NEW', 'CONTINUING');

-- AlterTable
ALTER TABLE "fee_structures"
  ADD COLUMN "academicYearId" TEXT,
  ADD COLUMN "semesterNumber" INTEGER,
  ADD COLUMN "batchId" TEXT,
  ADD COLUMN "studentType" "FeeStudentType" NOT NULL DEFAULT 'ALL';

ALTER TABLE "fee_structures" ADD CONSTRAINT "fee_structures_academicYearId_fkey" FOREIGN KEY ("academicYearId") REFERENCES "academic_years"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "fee_structures" ADD CONSTRAINT "fee_structures_batchId_fkey" FOREIGN KEY ("batchId") REFERENCES "batches"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- CreateTable
CREATE TABLE "invoice_installments" (
  "id" TEXT NOT NULL,
  "invoiceId" TEXT NOT NULL,
  "seq" INTEGER NOT NULL,
  "amount" DOUBLE PRECISION NOT NULL,
  "dueDate" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "invoice_installments_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "invoice_installments_invoiceId_seq_key" ON "invoice_installments"("invoiceId", "seq");
ALTER TABLE "invoice_installments" ADD CONSTRAINT "invoice_installments_invoiceId_fkey" FOREIGN KEY ("invoiceId") REFERENCES "invoices"("id") ON DELETE CASCADE ON UPDATE CASCADE;
