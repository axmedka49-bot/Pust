-- CreateEnum
CREATE TYPE "StudentStatus" AS ENUM ('ACTIVE', 'SUSPENDED', 'GRADUATED', 'ALUMNI', 'TRANSFERRED_OUT', 'INACTIVE');

-- CreateEnum
CREATE TYPE "StudentGender" AS ENUM ('MALE', 'FEMALE', 'OTHER', 'NOT_SPECIFIED');

-- CreateEnum
CREATE TYPE "DocumentCategory" AS ENUM ('ID', 'PASSPORT', 'BIRTH_CERTIFICATE', 'TRANSCRIPT', 'ACCEPTANCE_LETTER', 'CERTIFICATE', 'MEDICAL', 'OTHER');

-- CreateEnum
CREATE TYPE "TransferStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED', 'COMPLETED');

-- CreateEnum
CREATE TYPE "SuspensionStatus" AS ENUM ('ACTIVE', 'REVOKED', 'EXPIRED');

-- CreateTable
CREATE TABLE "student_profiles" (
    "id" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "campusId" TEXT,
    "dateOfBirth" TIMESTAMP(3),
    "gender" "StudentGender" NOT NULL DEFAULT 'NOT_SPECIFIED',
    "nationalId" TEXT,
    "phone" TEXT,
    "address" TEXT,
    "photoUrl" TEXT,
    "program" TEXT,
    "department" TEXT,
    "yearOfStudy" INTEGER,
    "enrollmentDate" TIMESTAMP(3),
    "currentGpa" DOUBLE PRECISION,
    "status" "StudentStatus" NOT NULL DEFAULT 'ACTIVE',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "student_profiles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "guardians" (
    "id" TEXT NOT NULL,
    "studentProfileId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "relationship" TEXT NOT NULL,
    "phone" TEXT,
    "email" TEXT,
    "occupation" TEXT,
    "primaryContact" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "guardians_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "student_documents" (
    "id" TEXT NOT NULL,
    "studentProfileId" TEXT NOT NULL,
    "category" "DocumentCategory" NOT NULL DEFAULT 'OTHER',
    "name" TEXT NOT NULL,
    "url" TEXT,
    "mimeType" TEXT,
    "size" INTEGER,
    "verified" BOOLEAN NOT NULL DEFAULT false,
    "uploadedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "student_documents_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "medical_records" (
    "id" TEXT NOT NULL,
    "studentProfileId" TEXT NOT NULL,
    "bloodGroup" TEXT,
    "conditions" TEXT[],
    "allergies" TEXT[],
    "medications" TEXT[],
    "immunizations" TEXT[],
    "emergencyName" TEXT,
    "emergencyPhone" TEXT,
    "emergencyRelation" TEXT,
    "createdBy" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "medical_records_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "student_transfers" (
    "id" TEXT NOT NULL,
    "studentProfileId" TEXT NOT NULL,
    "fromCampusId" TEXT,
    "toCampusId" TEXT,
    "reason" TEXT,
    "status" "TransferStatus" NOT NULL DEFAULT 'PENDING',
    "decidedBy" TEXT,
    "decidedAt" TIMESTAMP(3),
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "student_transfers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "student_suspensions" (
    "id" TEXT NOT NULL,
    "studentProfileId" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "startDate" TIMESTAMP(3) NOT NULL,
    "endDate" TIMESTAMP(3),
    "status" "SuspensionStatus" NOT NULL DEFAULT 'ACTIVE',
    "decidedBy" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "revokedAt" TIMESTAMP(3),

    CONSTRAINT "student_suspensions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "student_graduations" (
    "id" TEXT NOT NULL,
    "studentProfileId" TEXT NOT NULL,
    "degree" TEXT,
    "classification" TEXT,
    "ceremonyDate" TIMESTAMP(3),
    "awardDate" TIMESTAMP(3),
    "notes" TEXT,
    "createdBy" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "student_graduations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "student_alumni" (
    "id" TEXT NOT NULL,
    "studentProfileId" TEXT NOT NULL,
    "currentEmployer" TEXT,
    "position" TEXT,
    "alumniEmail" TEXT,
    "linkedin" TEXT,
    "phone" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "student_alumni_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "student_profiles_studentId_key" ON "student_profiles"("studentId");

-- CreateIndex
CREATE UNIQUE INDEX "student_profiles_userId_key" ON "student_profiles"("userId");

-- CreateIndex
CREATE INDEX "student_profiles_studentId_idx" ON "student_profiles"("studentId");

-- CreateIndex
CREATE INDEX "student_profiles_status_idx" ON "student_profiles"("status");

-- CreateIndex
CREATE INDEX "student_profiles_campusId_idx" ON "student_profiles"("campusId");

-- CreateIndex
CREATE INDEX "guardians_studentProfileId_idx" ON "guardians"("studentProfileId");

-- CreateIndex
CREATE INDEX "student_documents_studentProfileId_idx" ON "student_documents"("studentProfileId");

-- CreateIndex
CREATE UNIQUE INDEX "medical_records_studentProfileId_key" ON "medical_records"("studentProfileId");

-- CreateIndex
CREATE INDEX "student_transfers_studentProfileId_idx" ON "student_transfers"("studentProfileId");

-- CreateIndex
CREATE INDEX "student_suspensions_studentProfileId_idx" ON "student_suspensions"("studentProfileId");

-- CreateIndex
CREATE UNIQUE INDEX "student_graduations_studentProfileId_key" ON "student_graduations"("studentProfileId");

-- CreateIndex
CREATE UNIQUE INDEX "student_alumni_studentProfileId_key" ON "student_alumni"("studentProfileId");

-- AddForeignKey
ALTER TABLE "student_profiles" ADD CONSTRAINT "student_profiles_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "student_profiles" ADD CONSTRAINT "student_profiles_campusId_fkey" FOREIGN KEY ("campusId") REFERENCES "campuses"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "guardians" ADD CONSTRAINT "guardians_studentProfileId_fkey" FOREIGN KEY ("studentProfileId") REFERENCES "student_profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "student_documents" ADD CONSTRAINT "student_documents_studentProfileId_fkey" FOREIGN KEY ("studentProfileId") REFERENCES "student_profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "medical_records" ADD CONSTRAINT "medical_records_studentProfileId_fkey" FOREIGN KEY ("studentProfileId") REFERENCES "student_profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "student_transfers" ADD CONSTRAINT "student_transfers_studentProfileId_fkey" FOREIGN KEY ("studentProfileId") REFERENCES "student_profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "student_suspensions" ADD CONSTRAINT "student_suspensions_studentProfileId_fkey" FOREIGN KEY ("studentProfileId") REFERENCES "student_profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "student_graduations" ADD CONSTRAINT "student_graduations_studentProfileId_fkey" FOREIGN KEY ("studentProfileId") REFERENCES "student_profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "student_alumni" ADD CONSTRAINT "student_alumni_studentProfileId_fkey" FOREIGN KEY ("studentProfileId") REFERENCES "student_profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

