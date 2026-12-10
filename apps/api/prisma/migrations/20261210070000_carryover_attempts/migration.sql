-- CreateEnum
CREATE TYPE "AttemptType" AS ENUM ('REGULAR', 'CARRYOVER', 'RETAKE');

-- DropIndex
DROP INDEX "student_course_registrations_studentProfileId_courseId_key";

-- AlterTable
ALTER TABLE "registration_policies" ADD COLUMN     "allowPassedRetake" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "maxCourseAttempts" INTEGER NOT NULL DEFAULT 3,
ADD COLUMN     "retakeFeePerCredit" DOUBLE PRECISION NOT NULL DEFAULT 0,
ADD COLUMN     "retakeFlatFee" DOUBLE PRECISION NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "student_course_registrations" ADD COLUMN     "attemptNumber" INTEGER NOT NULL DEFAULT 1,
ADD COLUMN     "attemptType" "AttemptType" NOT NULL DEFAULT 'REGULAR',
ADD COLUMN     "invoiceId" TEXT,
ADD COLUMN     "replacesCourseId" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "student_course_registrations_invoiceId_key" ON "student_course_registrations"("invoiceId");

-- CreateIndex
CREATE UNIQUE INDEX "student_course_registrations_studentProfileId_courseId_seme_key" ON "student_course_registrations"("studentProfileId", "courseId", "semesterId");

-- AddForeignKey
ALTER TABLE "student_course_registrations" ADD CONSTRAINT "student_course_registrations_invoiceId_fkey" FOREIGN KEY ("invoiceId") REFERENCES "invoices"("id") ON DELETE SET NULL ON UPDATE CASCADE;


-- Attempts are separate rows, but only one may be open at a time.
CREATE UNIQUE INDEX "student_course_registrations_one_open"
  ON "student_course_registrations"("studentProfileId", "courseId") WHERE "status" = 'REGISTERED';
-- NULL semesters are not covered by the composite unique key.
CREATE UNIQUE INDEX "student_course_registrations_no_semester"
  ON "student_course_registrations"("studentProfileId", "courseId") WHERE "semesterId" IS NULL;
