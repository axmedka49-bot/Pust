-- CreateEnum
CREATE TYPE "AdmissionSource" AS ENUM ('ONLINE', 'DIRECT', 'TRANSFER', 'RE_ADMISSION');

-- CreateEnum
CREATE TYPE "AdmissionStatus" AS ENUM ('PENDING', 'REVIEWING', 'APPROVED', 'REJECTED', 'ENROLLED', 'WITHDRAWN');

-- CreateTable
CREATE TABLE "admission_applications" (
    "id" TEXT NOT NULL,
    "reference" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "firstName" TEXT NOT NULL,
    "lastName" TEXT NOT NULL,
    "phone" TEXT,
    "dateOfBirth" TIMESTAMP(3),
    "gender" "StudentGender" NOT NULL DEFAULT 'NOT_SPECIFIED',
    "nationalId" TEXT,
    "address" TEXT,
    "source" "AdmissionSource" NOT NULL DEFAULT 'ONLINE',
    "previousSchool" TEXT,
    "previousResult" TEXT,
    "intakeYear" TEXT,
    "year" INTEGER NOT NULL DEFAULT 1,
    "programId" TEXT,
    "status" "AdmissionStatus" NOT NULL DEFAULT 'PENDING',
    "notes" TEXT,
    "decidedBy" TEXT,
    "decidedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "studentProfileId" TEXT,

    CONSTRAINT "admission_applications_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "admission_applications_reference_key" ON "admission_applications"("reference");

-- CreateIndex
CREATE UNIQUE INDEX "admission_applications_studentProfileId_key" ON "admission_applications"("studentProfileId");

-- CreateIndex
CREATE INDEX "admission_applications_status_idx" ON "admission_applications"("status");

-- CreateIndex
CREATE INDEX "admission_applications_email_idx" ON "admission_applications"("email");

-- CreateIndex
CREATE INDEX "admission_applications_programId_idx" ON "admission_applications"("programId");

-- AddForeignKey
ALTER TABLE "admission_applications" ADD CONSTRAINT "admission_applications_programId_fkey" FOREIGN KEY ("programId") REFERENCES "programs"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "admission_applications" ADD CONSTRAINT "admission_applications_studentProfileId_fkey" FOREIGN KEY ("studentProfileId") REFERENCES "student_profiles"("id") ON DELETE SET NULL ON UPDATE CASCADE;
