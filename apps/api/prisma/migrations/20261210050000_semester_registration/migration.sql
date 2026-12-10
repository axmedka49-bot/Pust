-- Rename tables in place so their rows are kept.
ALTER TABLE "semester_enrollments" RENAME TO "student_semester_registrations";
ALTER TABLE "student_semester_registrations" RENAME CONSTRAINT "semester_enrollments_pkey" TO "student_semester_registrations_pkey";
ALTER TABLE "student_semester_registrations" RENAME CONSTRAINT "semester_enrollments_studentProfileId_fkey" TO "student_semester_registrations_studentProfileId_fkey";
ALTER TABLE "student_semester_registrations" RENAME CONSTRAINT "semester_enrollments_semesterId_fkey" TO "student_semester_registrations_semesterId_fkey";
ALTER INDEX "semester_enrollments_studentProfileId_idx" RENAME TO "student_semester_registrations_studentProfileId_idx";
ALTER INDEX "semester_enrollments_semesterId_idx" RENAME TO "student_semester_registrations_semesterId_idx";
ALTER INDEX "semester_enrollments_status_idx" RENAME TO "student_semester_registrations_status_idx";
ALTER INDEX "semester_enrollments_studentProfileId_semesterId_key" RENAME TO "student_semester_registrations_studentProfileId_semesterId_key";
ALTER TABLE "student_enrollments" RENAME TO "student_course_registrations";
ALTER TABLE "student_course_registrations" RENAME CONSTRAINT "student_enrollments_pkey" TO "student_course_registrations_pkey";
ALTER TABLE "student_course_registrations" RENAME CONSTRAINT "student_enrollments_studentProfileId_fkey" TO "student_course_registrations_studentProfileId_fkey";
ALTER TABLE "student_course_registrations" RENAME CONSTRAINT "student_enrollments_courseId_fkey" TO "student_course_registrations_courseId_fkey";
ALTER TABLE "student_course_registrations" RENAME CONSTRAINT "student_enrollments_semesterId_fkey" TO "student_course_registrations_semesterId_fkey";
ALTER INDEX "student_enrollments_studentProfileId_courseId_key" RENAME TO "student_course_registrations_studentProfileId_courseId_key";

ALTER TABLE "student_semester_registrations"
  ADD COLUMN "semesterNumber" INTEGER,
  ADD COLUMN "batchName" TEXT,
  ADD COLUMN "sectionName" TEXT,
  ADD COLUMN "registeredBy" TEXT,
  ADD COLUMN "overrideReason" TEXT;

-- CreateTable
CREATE TABLE "registration_policies" (
    "id" TEXT NOT NULL DEFAULT 'default',
    "requireFinancialClearance" BOOLEAN NOT NULL DEFAULT true,
    "allowedBalance" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "enforceRegistrationWindow" BOOLEAN NOT NULL DEFAULT false,
    "requireBatch" BOOLEAN NOT NULL DEFAULT false,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "registration_policies_pkey" PRIMARY KEY ("id")
);

