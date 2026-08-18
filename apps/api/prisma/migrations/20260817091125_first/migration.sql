-- CreateEnum
CREATE TYPE "SemesterEnrollmentStatus" AS ENUM ('ENROLLED', 'WITHDRAWN', 'COMPLETED');

-- CreateEnum
CREATE TYPE "SemesterStatus" AS ENUM ('UPCOMING', 'ACTIVE', 'COMPLETED', 'ARCHIVED');

-- AlterTable
ALTER TABLE "semesters" ADD COLUMN     "status" "SemesterStatus" NOT NULL DEFAULT 'UPCOMING';

-- CreateTable
CREATE TABLE "semester_enrollments" (
    "id" TEXT NOT NULL,
    "studentProfileId" TEXT NOT NULL,
    "semesterId" TEXT NOT NULL,
    "status" "SemesterEnrollmentStatus" NOT NULL DEFAULT 'ENROLLED',
    "termGpa" DOUBLE PRECISION,
    "enrolledAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "withdrawnAt" TIMESTAMP(3),
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "semester_enrollments_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "semester_enrollments_studentProfileId_idx" ON "semester_enrollments"("studentProfileId");

-- CreateIndex
CREATE INDEX "semester_enrollments_semesterId_idx" ON "semester_enrollments"("semesterId");

-- CreateIndex
CREATE INDEX "semester_enrollments_status_idx" ON "semester_enrollments"("status");

-- CreateIndex
CREATE UNIQUE INDEX "semester_enrollments_studentProfileId_semesterId_key" ON "semester_enrollments"("studentProfileId", "semesterId");

-- AddForeignKey
ALTER TABLE "semester_enrollments" ADD CONSTRAINT "semester_enrollments_studentProfileId_fkey" FOREIGN KEY ("studentProfileId") REFERENCES "student_profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "semester_enrollments" ADD CONSTRAINT "semester_enrollments_semesterId_fkey" FOREIGN KEY ("semesterId") REFERENCES "semesters"("id") ON DELETE CASCADE ON UPDATE CASCADE;
