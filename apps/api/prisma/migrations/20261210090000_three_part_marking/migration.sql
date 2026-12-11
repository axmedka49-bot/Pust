-- Every subject is marked in three parts: assessments 30, mid-term 20, final 50.
INSERT INTO "exam_templates" ("id", "type", "label", "maxMarks", "weightPct", "active", "createdAt", "updatedAt")
VALUES
  (gen_random_uuid()::text, 'CONTINUOUS_ASSESSMENT', 'Assessments', 30, 30, true, now(), now()),
  (gen_random_uuid()::text, 'MIDTERM', 'Mid-term', 20, 20, true, now(), now()),
  (gen_random_uuid()::text, 'FINAL', 'Final exam', 50, 50, true, now(), now())
ON CONFLICT ("type") DO UPDATE
  SET "label" = EXCLUDED."label", "maxMarks" = EXCLUDED."maxMarks", "weightPct" = EXCLUDED."weightPct",
      "active" = true, "updatedAt" = now();

-- Kept for the exams already recorded with them, but no longer offered.
UPDATE "exam_templates" SET "active" = false, "updatedAt" = now()
WHERE "type" NOT IN ('CONTINUOUS_ASSESSMENT', 'MIDTERM', 'FINAL');
