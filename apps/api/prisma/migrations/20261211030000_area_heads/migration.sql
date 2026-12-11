-- Deans and Heads of Department view and approve only, within their own faculty or department.
-- Does nothing on an empty database, where the seed creates the roles.
INSERT INTO "permissions" ("id", "key", "name", "category")
SELECT gen_random_uuid()::text, 'results.approve', 'approve', 'Operations'
WHERE EXISTS (SELECT 1 FROM "roles")
ON CONFLICT ("key") DO NOTHING;

INSERT INTO "roles" ("id", "key", "name", "system", "updatedAt")
SELECT gen_random_uuid()::text, 'DEPARTMENT_HEAD', 'Head of Department', true, CURRENT_TIMESTAMP
WHERE EXISTS (SELECT 1 FROM "roles")
ON CONFLICT ("key") DO NOTHING;

DELETE FROM "_PermissionToRole"
WHERE "B" IN (SELECT "id" FROM "roles" WHERE "key" IN ('FACULTY_DEAN', 'DEPARTMENT_HEAD'));

INSERT INTO "_PermissionToRole" ("A", "B")
SELECT p."id", r."id" FROM "permissions" p, "roles" r
WHERE (r."key" IN ('FACULTY_DEAN', 'DEPARTMENT_HEAD')
       AND p."key" IN ('student.records.view', 'results.view', 'results.approve', 'reports.academic.view'))
   OR (r."key" IN ('SUPER_ADMIN', 'INSTITUTION_ADMIN', 'REGISTRAR') AND p."key" = 'results.approve')
ON CONFLICT DO NOTHING;
