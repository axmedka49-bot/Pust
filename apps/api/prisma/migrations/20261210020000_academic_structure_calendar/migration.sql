-- CreateEnum
CREATE TYPE "AcademicYearStatus" AS ENUM ('PLANNED', 'ACTIVE', 'CLOSED');

-- CreateEnum
CREATE TYPE "CalendarEventType" AS ENUM ('REGISTRATION', 'LECTURES', 'EXAMINATION', 'HOLIDAY', 'RESULTS', 'GRADUATION', 'OTHER');

-- Rename keeps existing rows valid.
ALTER TYPE "SemesterStatus" RENAME VALUE 'ARCHIVED' TO 'CLOSED';

-- DropForeignKey
ALTER TABLE "departments" DROP CONSTRAINT "departments_facultyId_fkey";

-- DropForeignKey
ALTER TABLE "programs" DROP CONSTRAINT "programs_departmentId_fkey";

-- DropForeignKey
ALTER TABLE "semesters" DROP CONSTRAINT "semesters_academicYearId_fkey";

-- AlterTable
ALTER TABLE "faculties" DROP COLUMN "dean",
ADD COLUMN     "deanId" TEXT,
ADD COLUMN     "email" TEXT,
ADD COLUMN     "phone" TEXT,
ADD COLUMN     "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

-- AlterTable
ALTER TABLE "departments" DROP COLUMN "head",
ADD COLUMN     "headId" TEXT,
ADD COLUMN     "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

-- AlterTable
ALTER TABLE "programs" ADD COLUMN     "admissionRequirements" TEXT,
ADD COLUMN     "description" TEXT,
ADD COLUMN     "totalSemesters" INTEGER NOT NULL DEFAULT 8,
ADD COLUMN     "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

-- AlterTable
ALTER TABLE "academic_years" ADD COLUMN     "status" "AcademicYearStatus" NOT NULL DEFAULT 'PLANNED',
ADD COLUMN     "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

-- AlterTable
ALTER TABLE "semesters" ADD COLUMN     "examEnd" TIMESTAMP(3),
ADD COLUMN     "examStart" TIMESTAMP(3),
ADD COLUMN     "number" INTEGER,
ADD COLUMN     "registrationOpens" TIMESTAMP(3),
ADD COLUMN     "resultsPublishAt" TIMESTAMP(3),
ADD COLUMN     "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

-- Number existing semesters by start date within their year.
UPDATE "semesters" s SET "number" = n.rn
FROM (
  SELECT "id", row_number() OVER (PARTITION BY "academicYearId" ORDER BY "startDate", "code") AS rn
  FROM "semesters"
) n
WHERE s."id" = n."id";
ALTER TABLE "semesters" ALTER COLUMN "number" SET NOT NULL;

UPDATE "academic_years" SET "status" = 'ACTIVE' WHERE "isCurrent";

-- CreateTable
CREATE TABLE "academic_levels" (
    "id" TEXT NOT NULL,
    "number" INTEGER NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "academic_levels_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "program_levels" (
    "programId" TEXT NOT NULL,
    "levelId" TEXT NOT NULL,

    CONSTRAINT "program_levels_pkey" PRIMARY KEY ("programId","levelId")
);

-- CreateTable
CREATE TABLE "academic_calendar_events" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "type" "CalendarEventType" NOT NULL DEFAULT 'OTHER',
    "startDate" TIMESTAMP(3) NOT NULL,
    "endDate" TIMESTAMP(3) NOT NULL,
    "description" TEXT,
    "academicYearId" TEXT NOT NULL,
    "semesterId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "academic_calendar_events_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "academic_levels_number_key" ON "academic_levels"("number");

-- CreateIndex
CREATE INDEX "program_levels_levelId_idx" ON "program_levels"("levelId");

-- CreateIndex
CREATE INDEX "academic_calendar_events_startDate_idx" ON "academic_calendar_events"("startDate");

-- CreateIndex
CREATE INDEX "academic_calendar_events_academicYearId_idx" ON "academic_calendar_events"("academicYearId");

-- CreateIndex
CREATE UNIQUE INDEX "semesters_academicYearId_number_key" ON "semesters"("academicYearId", "number");

-- AddForeignKey
ALTER TABLE "faculties" ADD CONSTRAINT "faculties_deanId_fkey" FOREIGN KEY ("deanId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "departments" ADD CONSTRAINT "departments_facultyId_fkey" FOREIGN KEY ("facultyId") REFERENCES "faculties"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "departments" ADD CONSTRAINT "departments_headId_fkey" FOREIGN KEY ("headId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "programs" ADD CONSTRAINT "programs_departmentId_fkey" FOREIGN KEY ("departmentId") REFERENCES "departments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "semesters" ADD CONSTRAINT "semesters_academicYearId_fkey" FOREIGN KEY ("academicYearId") REFERENCES "academic_years"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "program_levels" ADD CONSTRAINT "program_levels_programId_fkey" FOREIGN KEY ("programId") REFERENCES "programs"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "program_levels" ADD CONSTRAINT "program_levels_levelId_fkey" FOREIGN KEY ("levelId") REFERENCES "academic_levels"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "academic_calendar_events" ADD CONSTRAINT "academic_calendar_events_academicYearId_fkey" FOREIGN KEY ("academicYearId") REFERENCES "academic_years"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "academic_calendar_events" ADD CONSTRAINT "academic_calendar_events_semesterId_fkey" FOREIGN KEY ("semesterId") REFERENCES "semesters"("id") ON DELETE SET NULL ON UPDATE CASCADE;


-- At most one current academic year (Prisma cannot express partial indexes).
UPDATE "academic_years" SET "isCurrent" = false
WHERE "isCurrent" AND "id" <> (SELECT "id" FROM "academic_years" WHERE "isCurrent" ORDER BY "startDate" DESC LIMIT 1);
CREATE UNIQUE INDEX "academic_years_one_current" ON "academic_years" ((true)) WHERE "isCurrent";

-- Starter levels.
INSERT INTO "academic_levels" ("id", "number", "name", "updatedAt")
SELECT gen_random_uuid()::text, n, 'Year ' || n, CURRENT_TIMESTAMP FROM generate_series(1, 4) n
ON CONFLICT ("number") DO NOTHING;
