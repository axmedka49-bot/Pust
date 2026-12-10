-- CreateEnum
CREATE TYPE "SemesterType" AS ENUM ('REGULAR', 'SUMMER');

-- CreateEnum
CREATE TYPE "ProgressionOutcome" AS ENUM ('PROMOTED', 'CONDITIONAL', 'PROBATION', 'REPEAT', 'PENDING');

-- CreateEnum
CREATE TYPE "ProgressionRunStatus" AS ENUM ('DRAFT', 'SUBMITTED', 'APPROVED', 'EXECUTING', 'EXECUTED', 'CANCELLED');

-- AlterTable
ALTER TABLE "semesters" ADD COLUMN     "type" "SemesterType" NOT NULL DEFAULT 'REGULAR';

-- CreateTable
CREATE TABLE "grade_bands" (
    "id" TEXT NOT NULL,
    "letter" TEXT NOT NULL,
    "minScore" DOUBLE PRECISION NOT NULL,
    "points" DOUBLE PRECISION NOT NULL,

    CONSTRAINT "grade_bands_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "progression_policies" (
    "id" TEXT NOT NULL,
    "programId" TEXT,
    "minCgpa" DOUBLE PRECISION NOT NULL DEFAULT 2.0,
    "promoteMaxFailed" INTEGER NOT NULL DEFAULT 0,
    "conditionalMaxFailed" INTEGER NOT NULL DEFAULT 2,
    "repeatBelowGpa" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "minSemesterCredits" INTEGER NOT NULL DEFAULT 0,
    "requireSeparateApprover" BOOLEAN NOT NULL DEFAULT false,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "progression_policies_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "progression_runs" (
    "id" TEXT NOT NULL,
    "fromSemesterId" TEXT NOT NULL,
    "toSemesterId" TEXT NOT NULL,
    "scope" TEXT NOT NULL,
    "status" "ProgressionRunStatus" NOT NULL DEFAULT 'DRAFT',
    "createdBy" TEXT NOT NULL,
    "submittedBy" TEXT,
    "submittedAt" TIMESTAMP(3),
    "approvedBy" TEXT,
    "approvedAt" TIMESTAMP(3),
    "executedBy" TEXT,
    "executedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "progression_runs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "student_progressions" (
    "id" TEXT NOT NULL,
    "runId" TEXT NOT NULL,
    "studentProfileId" TEXT NOT NULL,
    "registrationId" TEXT NOT NULL,
    "semesterNumber" INTEGER NOT NULL,
    "semesterGpa" DOUBLE PRECISION,
    "cgpa" DOUBLE PRECISION,
    "creditsEarned" INTEGER NOT NULL DEFAULT 0,
    "failedCourses" TEXT[],
    "notes" TEXT[],
    "recommendation" "ProgressionOutcome" NOT NULL,
    "decision" "ProgressionOutcome" NOT NULL,
    "overrideReason" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "executedAt" TIMESTAMP(3),
    "error" TEXT,

    CONSTRAINT "student_progressions_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "grade_bands_letter_key" ON "grade_bands"("letter");

-- CreateIndex
CREATE UNIQUE INDEX "grade_bands_minScore_key" ON "grade_bands"("minScore");

-- CreateIndex
CREATE UNIQUE INDEX "progression_policies_programId_key" ON "progression_policies"("programId");

-- CreateIndex
CREATE INDEX "student_progressions_studentProfileId_idx" ON "student_progressions"("studentProfileId");

-- CreateIndex
CREATE UNIQUE INDEX "student_progressions_runId_registrationId_key" ON "student_progressions"("runId", "registrationId");

-- AddForeignKey
ALTER TABLE "progression_runs" ADD CONSTRAINT "progression_runs_fromSemesterId_fkey" FOREIGN KEY ("fromSemesterId") REFERENCES "semesters"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "progression_runs" ADD CONSTRAINT "progression_runs_toSemesterId_fkey" FOREIGN KEY ("toSemesterId") REFERENCES "semesters"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "student_progressions" ADD CONSTRAINT "student_progressions_runId_fkey" FOREIGN KEY ("runId") REFERENCES "progression_runs"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "student_progressions" ADD CONSTRAINT "student_progressions_studentProfileId_fkey" FOREIGN KEY ("studentProfileId") REFERENCES "student_profiles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "student_progressions" ADD CONSTRAINT "student_progressions_registrationId_fkey" FOREIGN KEY ("registrationId") REFERENCES "student_semester_registrations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- The grading scale that was written into the code becomes editable data.
INSERT INTO "grade_bands" ("id", "letter", "minScore", "points")
SELECT md5(random()::text || v.letter)::uuid::text, v.letter, v.min, v.points
FROM (VALUES ('A',85,4.0),('A-',80,3.7),('B+',75,3.3),('B',70,3.0),('B-',65,2.7),
             ('C+',60,2.3),('C',55,2.0),('C-',50,1.7),('D',45,1.0),('F',0,0.0)) AS v(letter, min, points);

-- Move course results into the single result store.
INSERT INTO "assessment_grades"
  ("id", "studentProfileId", "courseId", "semesterId", "semesterName", "total", "grade", "points", "status", "publishedAt", "createdAt", "updatedAt")
SELECT r."id", r."studentProfileId", r."courseId", s."id", r."semester", r."score", r."grade", r."points",
       'PUBLISHED', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
FROM "course_results" r
LEFT JOIN LATERAL (
  SELECT "id" FROM "semesters" WHERE "name" = r."semester" OR "code" = r."semester" ORDER BY "startDate" LIMIT 1
) s ON true
WHERE NOT EXISTS (
  SELECT 1 FROM "assessment_grades" g
  WHERE g."studentProfileId" = r."studentProfileId" AND g."courseId" = r."courseId"
    AND (g."status" = 'PUBLISHED' OR g."semesterId" IS NOT DISTINCT FROM s."id")
);

-- Existing summer sessions must not move students forward.
UPDATE "semesters" SET "type" = 'SUMMER' WHERE "name" ILIKE '%sum%' OR "code" ILIKE '%sum%' OR "code" ILIKE 'SMY%';

-- A registration can be in only one live progression at a time.
CREATE UNIQUE INDEX "student_progressions_one_active" ON "student_progressions"("registrationId") WHERE "active";

-- DropForeignKey
ALTER TABLE "course_results" DROP CONSTRAINT "course_results_courseId_fkey";

-- DropForeignKey
ALTER TABLE "course_results" DROP CONSTRAINT "course_results_studentProfileId_fkey";

-- DropTable
DROP TABLE "course_results";

