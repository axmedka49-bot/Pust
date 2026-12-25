-- Sections become classes: one teaching group of a batch in one semester.
ALTER TABLE "batch_sections" ADD COLUMN "semesterId" TEXT,
ADD COLUMN "code" TEXT,
ADD COLUMN "shiftId" TEXT,
ADD COLUMN "coordinatorId" TEXT,
ADD COLUMN "active" BOOLEAN NOT NULL DEFAULT true;

CREATE TABLE "class_memberships" (
    "id" TEXT NOT NULL,
    "studentProfileId" TEXT NOT NULL,
    "semesterId" TEXT NOT NULL,
    "sectionId" TEXT NOT NULL,
    "assignedBy" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "class_memberships_pkey" PRIMARY KEY ("id")
);

-- Existing sections and their students move into the semester running now.
UPDATE "batch_sections" SET "semesterId" =
  (SELECT "id" FROM "semesters" WHERE "status" = 'ACTIVE' ORDER BY "startDate" DESC LIMIT 1);

INSERT INTO "class_memberships" ("id", "studentProfileId", "semesterId", "sectionId")
SELECT gen_random_uuid()::text, p."id", s."semesterId", s."id"
FROM "student_profiles" p
JOIN "batch_sections" s ON s."id" = p."sectionId"
WHERE s."semesterId" IS NOT NULL;

-- Never drop the old column while it still holds something that was not copied.
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM "student_profiles" p WHERE p."sectionId" IS NOT NULL
      AND NOT EXISTS (SELECT 1 FROM "class_memberships" m WHERE m."studentProfileId" = p."id")
  ) THEN
    RAISE EXCEPTION 'Students are in sections but no semester is ACTIVE. Activate a semester, then migrate again.';
  END IF;
END $$;

ALTER TABLE "student_profiles" DROP CONSTRAINT "student_profiles_sectionId_fkey";
DROP INDEX "student_profiles_sectionId_idx";
ALTER TABLE "student_profiles" DROP COLUMN "sectionId";

ALTER TABLE "course_assignments" ADD COLUMN "sectionId" TEXT;
DROP INDEX "course_assignments_courseId_lecturerId_semesterId_key";
CREATE INDEX "course_assignments_courseId_lecturerId_semesterId_idx" ON "course_assignments"("courseId", "lecturerId", "semesterId");
CREATE UNIQUE INDEX "course_assignments_whole_course_key" ON "course_assignments"("courseId", "lecturerId", "semesterId") WHERE "sectionId" IS NULL;
CREATE UNIQUE INDEX "course_assignments_sectionId_courseId_semesterId_key" ON "course_assignments"("sectionId", "courseId", "semesterId");

ALTER TABLE "assignments" ADD COLUMN "sectionIds" TEXT[] DEFAULT ARRAY[]::TEXT[];

DROP INDEX "batch_sections_batchId_name_key";
CREATE UNIQUE INDEX "batch_sections_batchId_semesterId_name_key" ON "batch_sections"("batchId", "semesterId", "name");
CREATE UNIQUE INDEX "batch_sections_semesterId_code_key" ON "batch_sections"("semesterId", "code");

CREATE UNIQUE INDEX "class_memberships_studentProfileId_semesterId_key" ON "class_memberships"("studentProfileId", "semesterId");
CREATE INDEX "class_memberships_sectionId_idx" ON "class_memberships"("sectionId");
CREATE INDEX "class_memberships_semesterId_idx" ON "class_memberships"("semesterId");

ALTER TABLE "batch_sections" ADD CONSTRAINT "batch_sections_semesterId_fkey" FOREIGN KEY ("semesterId") REFERENCES "semesters"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "batch_sections" ADD CONSTRAINT "batch_sections_shiftId_fkey" FOREIGN KEY ("shiftId") REFERENCES "shifts"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "batch_sections" ADD CONSTRAINT "batch_sections_coordinatorId_fkey" FOREIGN KEY ("coordinatorId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "class_memberships" ADD CONSTRAINT "class_memberships_studentProfileId_fkey" FOREIGN KEY ("studentProfileId") REFERENCES "student_profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "class_memberships" ADD CONSTRAINT "class_memberships_semesterId_fkey" FOREIGN KEY ("semesterId") REFERENCES "semesters"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "class_memberships" ADD CONSTRAINT "class_memberships_sectionId_fkey" FOREIGN KEY ("sectionId") REFERENCES "batch_sections"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "course_assignments" ADD CONSTRAINT "course_assignments_sectionId_fkey" FOREIGN KEY ("sectionId") REFERENCES "batch_sections"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
