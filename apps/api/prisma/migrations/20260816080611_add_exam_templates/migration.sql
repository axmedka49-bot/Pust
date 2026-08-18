-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "ExamType" ADD VALUE 'CAT';
ALTER TYPE "ExamType" ADD VALUE 'ATTENDANCE';

-- AlterTable
ALTER TABLE "exams" ADD COLUMN     "templateId" TEXT;

-- CreateTable
CREATE TABLE "exam_templates" (
    "id" TEXT NOT NULL,
    "type" "ExamType" NOT NULL,
    "label" TEXT NOT NULL,
    "description" TEXT,
    "maxMarks" INTEGER NOT NULL DEFAULT 100,
    "weightPct" DOUBLE PRECISION DEFAULT 0,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "exam_templates_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "exam_templates_type_key" ON "exam_templates"("type");

-- CreateIndex
CREATE INDEX "exams_templateId_idx" ON "exams"("templateId");

-- AddForeignKey
ALTER TABLE "exams" ADD CONSTRAINT "exams_templateId_fkey" FOREIGN KEY ("templateId") REFERENCES "exam_templates"("id") ON DELETE SET NULL ON UPDATE CASCADE;
