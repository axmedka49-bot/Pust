-- Financial clearance: one policy per purpose, plus exemptions, sponsors and holds.
CREATE TYPE "ClearancePurpose" AS ENUM ('REGISTRATION', 'EXAMINATION', 'RESULTS', 'GRADUATION');
CREATE TYPE "ClearanceExceptionKind" AS ENUM ('EXEMPTED', 'SPONSORED', 'UNDER_REVIEW');

CREATE TABLE "clearance_policies" (
  "purpose" "ClearancePurpose" NOT NULL,
  "required" BOOLEAN NOT NULL DEFAULT false,
  "allowedBalance" DOUBLE PRECISION NOT NULL DEFAULT 0,
  "overdueOnly" BOOLEAN NOT NULL DEFAULT false,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "clearance_policies_pkey" PRIMARY KEY ("purpose")
);

-- Registration keeps the rule it already had: required unless switched off, overdue invoices only.
INSERT INTO "clearance_policies" ("purpose", "required", "allowedBalance", "overdueOnly")
SELECT 'REGISTRATION', COALESCE((SELECT "requireFinancialClearance" FROM "registration_policies" LIMIT 1), true),
       COALESCE((SELECT "allowedBalance" FROM "registration_policies" LIMIT 1), 0), true;
INSERT INTO "clearance_policies" ("purpose", "required", "allowedBalance", "overdueOnly") VALUES
  ('EXAMINATION', false, 0, false),
  ('RESULTS', false, 0, false),
  ('GRADUATION', true, 0, false);

ALTER TABLE "registration_policies" DROP COLUMN "requireFinancialClearance";
ALTER TABLE "registration_policies" DROP COLUMN "allowedBalance";

CREATE TABLE "clearance_exceptions" (
  "id" TEXT NOT NULL,
  "studentProfileId" TEXT NOT NULL,
  "kind" "ClearanceExceptionKind" NOT NULL,
  "sponsorName" TEXT,
  "reason" TEXT NOT NULL,
  "purposes" "ClearancePurpose"[],
  "validFrom" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "validUntil" TIMESTAMP(3),
  "revokedAt" TIMESTAMP(3),
  "revokedBy" TEXT,
  "createdBy" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "clearance_exceptions_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "clearance_exceptions_studentProfileId_idx" ON "clearance_exceptions"("studentProfileId");
ALTER TABLE "clearance_exceptions" ADD CONSTRAINT "clearance_exceptions_studentProfileId_fkey"
  FOREIGN KEY ("studentProfileId") REFERENCES "student_profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Managing rules and exceptions is its own permission; roles that manage finance keep it.
INSERT INTO "permissions" ("id", "key", "name", "category")
SELECT gen_random_uuid()::text, 'finance.clearance.manage', 'manage', 'Finance'
WHERE EXISTS (SELECT 1 FROM "roles")
ON CONFLICT ("key") DO NOTHING;
INSERT INTO "_PermissionToRole" ("A", "B")
SELECT n."id", r."id"
FROM "permissions" n, "roles" r
WHERE n."key" = 'finance.clearance.manage'
  AND EXISTS (SELECT 1 FROM "_PermissionToRole" x JOIN "permissions" p ON p."id" = x."A"
              WHERE x."B" = r."id" AND p."key" = 'finance.manage')
ON CONFLICT DO NOTHING;
