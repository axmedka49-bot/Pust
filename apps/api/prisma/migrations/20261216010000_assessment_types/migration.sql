-- Assessment types the office can add, edit and remove. Assessments, mid-term and final exam
-- stay as the system's own three.

-- AlterEnum
ALTER TYPE "ExamType" ADD VALUE 'OTHER';

-- DropIndex
DROP INDEX "exam_templates_type_key";

-- AlterTable
ALTER TABLE "assessment_grades" ADD COLUMN     "partScores" JSONB NOT NULL DEFAULT '{}';

-- AlterTable
ALTER TABLE "exam_templates" ADD COLUMN     "key" TEXT,
ADD COLUMN     "sortOrder" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "system" BOOLEAN NOT NULL DEFAULT false;

UPDATE "exam_templates" SET
  "key" = CASE "type"::text
    WHEN 'CONTINUOUS_ASSESSMENT' THEN 'assessment'
    WHEN 'MIDTERM' THEN 'midterm'
    WHEN 'FINAL' THEN 'final'
    ELSE lower("type"::text) END,
  "sortOrder" = CASE "type"::text
    WHEN 'CONTINUOUS_ASSESSMENT' THEN 1
    WHEN 'MIDTERM' THEN 2
    WHEN 'FINAL' THEN 3
    ELSE 10 END,
  "system" = "type"::text IN ('CONTINUOUS_ASSESSMENT', 'MIDTERM', 'FINAL'),
  -- Other templates were never part of the mark; they stay off until the office turns them on.
  "active" = CASE WHEN "type"::text IN ('CONTINUOUS_ASSESSMENT', 'MIDTERM', 'FINAL') THEN "active" ELSE false END;

ALTER TABLE "exam_templates" ALTER COLUMN "key" SET NOT NULL;

-- CreateIndex
CREATE UNIQUE INDEX "exam_templates_key_key" ON "exam_templates"("key");

-- Existing results keep the marks they were given, by template key.
UPDATE "assessment_grades" SET "partScores" = jsonb_build_object(
  'assessment', "continuous_assessment",
  'midterm', "midtermScore",
  'final', "finalScore");

-- Exams created before templates were linked point at their template by type.
UPDATE "exams" e SET "templateId" = t."id"
FROM "exam_templates" t
WHERE e."templateId" IS NULL AND t."system" AND t."type" = e."type";
