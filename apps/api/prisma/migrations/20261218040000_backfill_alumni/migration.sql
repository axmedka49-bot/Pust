-- Students who graduated before alumni records were created automatically.
INSERT INTO "student_alumni" ("id", "studentProfileId", "updatedAt")
SELECT gen_random_uuid()::text, g."studentProfileId", NOW()
FROM "student_graduations" g
WHERE NOT EXISTS (SELECT 1 FROM "student_alumni" a WHERE a."studentProfileId" = g."studentProfileId");
