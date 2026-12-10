-- CreateEnum
CREATE TYPE "MovementType" AS ENUM ('SHIFT', 'BATCH', 'SEMESTER');

-- AlterTable
ALTER TABLE "student_profiles" ADD COLUMN     "batchId" TEXT,
ADD COLUMN     "shiftId" TEXT;

-- CreateTable
CREATE TABLE "shifts" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "startTime" TEXT,
    "endTime" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "shifts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "batches" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "programId" TEXT NOT NULL,
    "intakeYear" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "batches_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "student_movements" (
    "id" TEXT NOT NULL,
    "studentProfileId" TEXT NOT NULL,
    "type" "MovementType" NOT NULL,
    "fromLabel" TEXT,
    "toLabel" TEXT NOT NULL,
    "reason" TEXT,
    "createdBy" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "student_movements_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "shifts_code_key" ON "shifts"("code");

-- CreateIndex
CREATE UNIQUE INDEX "batches_code_key" ON "batches"("code");

-- CreateIndex
CREATE INDEX "batches_programId_idx" ON "batches"("programId");

-- CreateIndex
CREATE INDEX "student_movements_studentProfileId_idx" ON "student_movements"("studentProfileId");

-- CreateIndex
CREATE INDEX "student_movements_createdAt_idx" ON "student_movements"("createdAt");

-- CreateIndex
CREATE INDEX "student_profiles_batchId_idx" ON "student_profiles"("batchId");

-- CreateIndex
CREATE INDEX "student_profiles_shiftId_idx" ON "student_profiles"("shiftId");

-- AddForeignKey
ALTER TABLE "student_profiles" ADD CONSTRAINT "student_profiles_batchId_fkey" FOREIGN KEY ("batchId") REFERENCES "batches"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "student_profiles" ADD CONSTRAINT "student_profiles_shiftId_fkey" FOREIGN KEY ("shiftId") REFERENCES "shifts"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "batches" ADD CONSTRAINT "batches_programId_fkey" FOREIGN KEY ("programId") REFERENCES "programs"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "student_movements" ADD CONSTRAINT "student_movements_studentProfileId_fkey" FOREIGN KEY ("studentProfileId") REFERENCES "student_profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Starter shifts (rename or deactivate them under Academic Management > Shifts).
INSERT INTO "shifts" ("id", "code", "name") VALUES
  (gen_random_uuid()::text, 'AM', 'Morning'),
  (gen_random_uuid()::text, 'PM', 'Afternoon'),
  (gen_random_uuid()::text, 'EVE', 'Evening')
ON CONFLICT ("code") DO NOTHING;

-- Courses used to name their lecturer in free text. Turn exact full-name matches
-- into course assignments for the active semester so lecturers keep access.
INSERT INTO "course_assignments" ("id", "courseId", "lecturerId", "semesterId")
SELECT gen_random_uuid()::text, c."id", u."id", s."id"
FROM "courses" c
JOIN "users" u
  ON lower(regexp_replace(trim(c."lecturer"), '^(dr|mrs|mr|ms|prof)\.\s*', '', 'i'))
   = lower(regexp_replace(trim(u."firstName" || ' ' || u."lastName"), '^(dr|mrs|mr|ms|prof)\.\s*', '', 'i'))
JOIN "_RoleToUser" ru ON ru."B" = u."id"
JOIN "roles" r ON r."id" = ru."A" AND r."key" = 'LECTURER'
CROSS JOIN (
  SELECT "id" FROM "semesters" WHERE "isActive" ORDER BY "startDate" DESC LIMIT 1
) s
ON CONFLICT ("courseId", "lecturerId", "semesterId") DO NOTHING;
