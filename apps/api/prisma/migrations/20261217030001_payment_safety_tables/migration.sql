-- Numbers come from database sequences so every code path that creates an invoice or payment gets one.
CREATE SEQUENCE "invoice_number_seq";
CREATE SEQUENCE "receipt_number_seq";

ALTER TABLE "invoices" ADD COLUMN "number" TEXT;
WITH ordered AS (
  SELECT "id", "createdAt", row_number() OVER (ORDER BY "createdAt", "id") AS rn FROM "invoices"
)
UPDATE "invoices" i
SET "number" = 'INV-' || to_char(o."createdAt", 'YYYY') || '-' || lpad(o.rn::text, 6, '0')
FROM ordered o WHERE o."id" = i."id";
SELECT setval('invoice_number_seq', (SELECT count(*) + 1 FROM "invoices"), false);
ALTER TABLE "invoices" ALTER COLUMN "number" SET DEFAULT
  ('INV-' || to_char(now(), 'YYYY') || '-' || lpad(nextval('invoice_number_seq')::text, 6, '0'));
ALTER TABLE "invoices" ALTER COLUMN "number" SET NOT NULL;
CREATE UNIQUE INDEX "invoices_number_key" ON "invoices"("number");

ALTER TABLE "payments" ADD COLUMN "receiptNumber" TEXT;
ALTER TABLE "payments" ADD COLUMN "excess" DOUBLE PRECISION NOT NULL DEFAULT 0;
ALTER TABLE "payments" ADD COLUMN "recordedBy" TEXT;
ALTER TABLE "payments" ADD COLUMN "reversalOfId" TEXT;
ALTER TABLE "payments" ADD COLUMN "reversalReason" TEXT;
WITH ordered AS (
  SELECT "id", "paidAt", row_number() OVER (ORDER BY "paidAt", "id") AS rn FROM "payments"
)
UPDATE "payments" p
SET "receiptNumber" = 'RCP-' || to_char(o."paidAt", 'YYYY') || '-' || lpad(o.rn::text, 6, '0')
FROM ordered o WHERE o."id" = p."id";
SELECT setval('receipt_number_seq', (SELECT count(*) + 1 FROM "payments"), false);
ALTER TABLE "payments" ALTER COLUMN "receiptNumber" SET DEFAULT
  ('RCP-' || to_char(now(), 'YYYY') || '-' || lpad(nextval('receipt_number_seq')::text, 6, '0'));
ALTER TABLE "payments" ALTER COLUMN "receiptNumber" SET NOT NULL;
CREATE UNIQUE INDEX "payments_receiptNumber_key" ON "payments"("receiptNumber");
CREATE UNIQUE INDEX "payments_reversalOfId_key" ON "payments"("reversalOfId");
CREATE INDEX "payments_invoiceId_idx" ON "payments"("invoiceId");
CREATE INDEX "payments_recordedBy_idx" ON "payments"("recordedBy");
CREATE INDEX "payments_paidAt_idx" ON "payments"("paidAt");
ALTER TABLE "payments" ADD CONSTRAINT "payments_recordedBy_fkey"
  FOREIGN KEY ("recordedBy") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "payments" ADD CONSTRAINT "payments_reversalOfId_fkey"
  FOREIGN KEY ("reversalOfId") REFERENCES "payments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE TABLE "student_credits" (
  "id" TEXT NOT NULL,
  "studentProfileId" TEXT NOT NULL,
  "amount" DOUBLE PRECISION NOT NULL,
  "reason" TEXT NOT NULL,
  "paymentId" TEXT,
  "invoiceId" TEXT,
  "createdBy" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "student_credits_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "student_credits_studentProfileId_idx" ON "student_credits"("studentProfileId");
ALTER TABLE "student_credits" ADD CONSTRAINT "student_credits_studentProfileId_fkey"
  FOREIGN KEY ("studentProfileId") REFERENCES "student_profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Reversing and refunding get their own permission; roles that can take payments keep it.
INSERT INTO "permissions" ("id", "key", "name", "category")
SELECT gen_random_uuid()::text, 'finance.payments.reverse', 'reverse', 'Finance'
WHERE EXISTS (SELECT 1 FROM "roles")
ON CONFLICT ("key") DO NOTHING;
INSERT INTO "_PermissionToRole" ("A", "B")
SELECT n."id", r."id"
FROM "permissions" n, "roles" r
WHERE n."key" = 'finance.payments.reverse'
  AND EXISTS (SELECT 1 FROM "_PermissionToRole" x JOIN "permissions" p ON p."id" = x."A"
              WHERE x."B" = r."id" AND p."key" = 'finance.payments.record')
ON CONFLICT DO NOTHING;
