CREATE TABLE "system_settings" (
  "id" TEXT NOT NULL DEFAULT 'default',
  "universityName" TEXT NOT NULL DEFAULT 'PUST University',
  "shortName" TEXT NOT NULL DEFAULT 'PUST',
  "systemTitle" TEXT NOT NULL DEFAULT 'University ERP',
  "primaryColor" TEXT NOT NULL DEFAULT '#1450d2',
  "logoFile" TEXT,
  "logoUpdatedAt" TIMESTAMP(3),
  "address" TEXT,
  "phone" TEXT,
  "email" TEXT,
  "website" TEXT,
  "currencySymbol" TEXT NOT NULL DEFAULT '$',
  "updatedBy" TEXT,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "system_settings_pkey" PRIMARY KEY ("id")
);

-- Changing system settings is its own permission. Super admins and institution admins keep access to the Settings page.
INSERT INTO "permissions" ("id", "key", "name", "category")
SELECT gen_random_uuid()::text, 'system.settings.manage', 'manage', 'System'
WHERE EXISTS (SELECT 1 FROM "roles")
ON CONFLICT ("key") DO NOTHING;
INSERT INTO "_PermissionToRole" ("A", "B")
SELECT n."id", r."id"
FROM "permissions" n, "roles" r
WHERE n."key" = 'system.settings.manage' AND r."key" IN ('SUPER_ADMIN', 'INSTITUTION_ADMIN')
ON CONFLICT DO NOTHING;
