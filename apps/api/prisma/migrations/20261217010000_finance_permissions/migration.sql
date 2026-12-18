-- Taking payments and approving expenses become their own permissions.
-- Every role that already held finance.manage keeps both, so nothing changes until an admin narrows a role.
-- Does nothing on an empty database, where the seed creates the permissions.
INSERT INTO "permissions" ("id", "key", "name", "category")
SELECT gen_random_uuid()::text, v.key, v.name, 'Finance'
FROM (VALUES ('finance.payments.record', 'record'), ('finance.expenses.approve', 'approve')) AS v(key, name)
WHERE EXISTS (SELECT 1 FROM "roles")
ON CONFLICT ("key") DO NOTHING;

INSERT INTO "_PermissionToRole" ("A", "B")
SELECT n."id", r."id"
FROM "permissions" n, "roles" r
WHERE n."key" IN ('finance.payments.record', 'finance.expenses.approve')
  AND EXISTS (SELECT 1 FROM "_PermissionToRole" x JOIN "permissions" p ON p."id" = x."A"
              WHERE x."B" = r."id" AND p."key" = 'finance.manage')
ON CONFLICT DO NOTHING;
