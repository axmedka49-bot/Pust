-- Examination Officer role and the examination office permission.
-- Does nothing on an empty database, where the seed creates the roles.
INSERT INTO "permissions" ("id", "key", "name", "category")
SELECT gen_random_uuid()::text, 'exams.office.manage', 'manage', 'Examinations'
WHERE EXISTS (SELECT 1 FROM "roles")
ON CONFLICT ("key") DO NOTHING;

INSERT INTO "roles" ("id", "key", "name", "system", "updatedAt")
SELECT gen_random_uuid()::text, 'EXAMINATION_OFFICER', 'Examination Officer', true, CURRENT_TIMESTAMP
WHERE EXISTS (SELECT 1 FROM "roles")
ON CONFLICT ("key") DO NOTHING;

-- Roles that could edit and publish results through academic administration keep doing so.
INSERT INTO "_PermissionToRole" ("A", "B")
SELECT o."id", r."id"
FROM "permissions" o, "roles" r
WHERE o."key" = 'exams.office.manage'
  AND (r."key" IN ('SUPER_ADMIN', 'INSTITUTION_ADMIN', 'REGISTRAR', 'EXAMINATION_OFFICER')
       OR (EXISTS (SELECT 1 FROM "_PermissionToRole" x JOIN "permissions" p ON p."id" = x."A"
                   WHERE x."B" = r."id" AND p."key" = 'academic.manage')
           AND EXISTS (SELECT 1 FROM "_PermissionToRole" x JOIN "permissions" p ON p."id" = x."A"
                   WHERE x."B" = r."id" AND p."key" = 'exams.manage')))
ON CONFLICT DO NOTHING;

INSERT INTO "_PermissionToRole" ("A", "B")
SELECT p."id", r."id" FROM "permissions" p, "roles" r
WHERE r."key" = 'EXAMINATION_OFFICER'
  AND p."key" IN ('student.records.view', 'results.view', 'exams.manage', 'results.manage', 'results.approve', 'reports.academic.view')
ON CONFLICT DO NOTHING;
