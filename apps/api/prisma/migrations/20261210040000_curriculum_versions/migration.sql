-- CreateEnum
CREATE TYPE "CurriculumStatus" AS ENUM ('DRAFT', 'PUBLISHED', 'ARCHIVED');

-- CreateEnum
CREATE TYPE "CourseType" AS ENUM ('THEORY', 'PRACTICAL', 'THEORY_PRACTICAL');

-- AlterTable
ALTER TABLE "batches" ADD COLUMN     "curriculumId" TEXT;

-- AlterTable
ALTER TABLE "courses" ADD COLUMN     "description" TEXT,
ADD COLUMN     "level" INTEGER,
ADD COLUMN     "type" "CourseType" NOT NULL DEFAULT 'THEORY';

-- AlterTable
ALTER TABLE "student_profiles" ADD COLUMN     "curriculumId" TEXT;

-- CreateTable
CREATE TABLE "program_curriculums" (
    "id" TEXT NOT NULL,
    "programId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "status" "CurriculumStatus" NOT NULL DEFAULT 'DRAFT',
    "effectiveYearId" TEXT,
    "notes" TEXT,
    "publishedAt" TIMESTAMP(3),
    "publishedBy" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "program_curriculums_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "curriculum_courses" (
    "id" TEXT NOT NULL,
    "curriculumId" TEXT NOT NULL,
    "courseId" TEXT NOT NULL,
    "semesterNumber" INTEGER NOT NULL,
    "position" INTEGER NOT NULL DEFAULT 0,
    "required" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "curriculum_courses_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "course_prerequisites" (
    "courseId" TEXT NOT NULL,
    "prerequisiteId" TEXT NOT NULL,

    CONSTRAINT "course_prerequisites_pkey" PRIMARY KEY ("courseId","prerequisiteId")
);

-- CreateTable
CREATE TABLE "course_equivalencies" (
    "courseId" TEXT NOT NULL,
    "equivalentId" TEXT NOT NULL,
    "note" TEXT,

    CONSTRAINT "course_equivalencies_pkey" PRIMARY KEY ("courseId","equivalentId")
);

-- CreateIndex
CREATE UNIQUE INDEX "program_curriculums_programId_name_key" ON "program_curriculums"("programId", "name");

-- CreateIndex
CREATE INDEX "curriculum_courses_courseId_idx" ON "curriculum_courses"("courseId");

-- CreateIndex
CREATE UNIQUE INDEX "curriculum_courses_curriculumId_courseId_key" ON "curriculum_courses"("curriculumId", "courseId");

-- CreateIndex
CREATE INDEX "course_prerequisites_prerequisiteId_idx" ON "course_prerequisites"("prerequisiteId");

-- CreateIndex
CREATE INDEX "course_equivalencies_equivalentId_idx" ON "course_equivalencies"("equivalentId");

-- AddForeignKey
ALTER TABLE "student_profiles" ADD CONSTRAINT "student_profiles_curriculumId_fkey" FOREIGN KEY ("curriculumId") REFERENCES "program_curriculums"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "program_curriculums" ADD CONSTRAINT "program_curriculums_programId_fkey" FOREIGN KEY ("programId") REFERENCES "programs"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "program_curriculums" ADD CONSTRAINT "program_curriculums_effectiveYearId_fkey" FOREIGN KEY ("effectiveYearId") REFERENCES "academic_years"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "curriculum_courses" ADD CONSTRAINT "curriculum_courses_curriculumId_fkey" FOREIGN KEY ("curriculumId") REFERENCES "program_curriculums"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "curriculum_courses" ADD CONSTRAINT "curriculum_courses_courseId_fkey" FOREIGN KEY ("courseId") REFERENCES "courses"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "course_prerequisites" ADD CONSTRAINT "course_prerequisites_courseId_fkey" FOREIGN KEY ("courseId") REFERENCES "courses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "course_prerequisites" ADD CONSTRAINT "course_prerequisites_prerequisiteId_fkey" FOREIGN KEY ("prerequisiteId") REFERENCES "courses"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "course_equivalencies" ADD CONSTRAINT "course_equivalencies_courseId_fkey" FOREIGN KEY ("courseId") REFERENCES "courses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "course_equivalencies" ADD CONSTRAINT "course_equivalencies_equivalentId_fkey" FOREIGN KEY ("equivalentId") REFERENCES "courses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "batches" ADD CONSTRAINT "batches_curriculumId_fkey" FOREIGN KEY ("curriculumId") REFERENCES "program_curriculums"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Carry the old program courses into a published first curriculum per program.
INSERT INTO "program_curriculums" ("id", "programId", "name", "status", "publishedAt")
SELECT md5(random()::text || p."id")::uuid::text, p."id", 'Initial', 'PUBLISHED', CURRENT_TIMESTAMP
FROM "programs" p
WHERE EXISTS (SELECT 1 FROM "program_courses" pc WHERE pc."programId" = p."id");

INSERT INTO "curriculum_courses" ("id", "curriculumId", "courseId", "semesterNumber", "position", "required")
SELECT pc."id", cu."id", pc."courseId",
  GREATEST(1, LEAST(p."totalSemesters", (pc."year" - 1) * GREATEST(1, CEIL(p."totalSemesters"::numeric / GREATEST(p."durationYears", 1))::int) + 1)),
  ROW_NUMBER() OVER (PARTITION BY pc."programId", pc."year" ORDER BY c."code") - 1,
  pc."required"
FROM "program_courses" pc
JOIN "programs" p ON p."id" = pc."programId"
JOIN "courses" c ON c."id" = pc."courseId"
JOIN "program_curriculums" cu ON cu."programId" = pc."programId" AND cu."name" = 'Initial';

UPDATE "batches" b SET "curriculumId" = cu."id"
FROM "program_curriculums" cu WHERE cu."programId" = b."programId" AND cu."name" = 'Initial';

UPDATE "student_profiles" s SET "curriculumId" = cu."id"
FROM "program_curriculums" cu WHERE cu."programId" = s."programId" AND cu."name" = 'Initial';

-- DropForeignKey
ALTER TABLE "program_courses" DROP CONSTRAINT "program_courses_courseId_fkey";

-- DropForeignKey
ALTER TABLE "program_courses" DROP CONSTRAINT "program_courses_programId_fkey";

-- DropTable
DROP TABLE "program_courses";

