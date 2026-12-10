-- CreateEnum
CREATE TYPE "BatchStatus" AS ENUM ('PLANNED', 'ACTIVE', 'CLOSED');

-- AlterEnum
ALTER TYPE "MovementType" ADD VALUE 'SECTION';

-- DropForeignKey
ALTER TABLE "batches" DROP CONSTRAINT "batches_programId_fkey";

-- AlterTable
ALTER TABLE "batches" ADD COLUMN     "admissionYearId" TEXT,
ADD COLUMN     "capacity" INTEGER,
ADD COLUMN     "description" TEXT,
ADD COLUMN     "expectedGraduationYear" INTEGER,
ADD COLUMN     "startingSemesterId" TEXT,
ADD COLUMN     "status" "BatchStatus" NOT NULL DEFAULT 'PLANNED',
ADD COLUMN     "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

-- Keep what the old columns said before dropping them.
UPDATE "batches" SET "status" = CASE WHEN "active" THEN 'ACTIVE'::"BatchStatus" ELSE 'CLOSED'::"BatchStatus" END;
UPDATE "batches" b SET "admissionYearId" = y."id"
  FROM "academic_years" y
  WHERE b."intakeYear" ~ '^[0-9]{4}$' AND EXTRACT(YEAR FROM y."startDate") = b."intakeYear"::int;

ALTER TABLE "batches" DROP COLUMN "active", DROP COLUMN "intakeYear";

-- AlterTable
ALTER TABLE "student_profiles" ADD COLUMN     "sectionId" TEXT;

-- CreateTable
CREATE TABLE "batch_sections" (
    "id" TEXT NOT NULL,
    "batchId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "capacity" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "batch_sections_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "batch_sections_batchId_name_key" ON "batch_sections"("batchId", "name");

-- CreateIndex
CREATE INDEX "batches_admissionYearId_idx" ON "batches"("admissionYearId");

-- CreateIndex
CREATE INDEX "student_profiles_sectionId_idx" ON "student_profiles"("sectionId");

-- AddForeignKey
ALTER TABLE "student_profiles" ADD CONSTRAINT "student_profiles_sectionId_fkey" FOREIGN KEY ("sectionId") REFERENCES "batch_sections"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "batches" ADD CONSTRAINT "batches_programId_fkey" FOREIGN KEY ("programId") REFERENCES "programs"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "batches" ADD CONSTRAINT "batches_admissionYearId_fkey" FOREIGN KEY ("admissionYearId") REFERENCES "academic_years"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "batches" ADD CONSTRAINT "batches_startingSemesterId_fkey" FOREIGN KEY ("startingSemesterId") REFERENCES "semesters"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "batch_sections" ADD CONSTRAINT "batch_sections_batchId_fkey" FOREIGN KEY ("batchId") REFERENCES "batches"("id") ON DELETE CASCADE ON UPDATE CASCADE;

