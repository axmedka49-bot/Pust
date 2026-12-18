-- One record per debt: the invoice. Tuition rows (fee, discount, scholarship) move onto it.
ALTER TABLE "invoices" ADD COLUMN "discountAmount" DOUBLE PRECISION NOT NULL DEFAULT 0;
ALTER TABLE "invoices" ADD COLUMN "scholarshipAmount" DOUBLE PRECISION NOT NULL DEFAULT 0;
ALTER TABLE "invoices" ADD COLUMN "feeStructureId" TEXT;

-- Tuition that already has an invoice: copy what the invoice does not hold.
UPDATE "invoices" i
SET "discountAmount" = t."discountAmount",
    "scholarshipAmount" = t."scholarshipAmount",
    "feeStructureId" = t."feeStructureId"
FROM "tuitions" t
WHERE t."invoiceId" = i."id";

-- Tuition without an invoice becomes an invoice, so its balance is not lost.
INSERT INTO "invoices" ("id", "studentProfileId", "item", "description", "amount", "discountAmount",
                        "scholarshipAmount", "paidAmount", "feeStructureId", "dueDate", "status", "semesterId", "createdAt")
SELECT gen_random_uuid()::text, t."studentProfileId", t."item", t."description", t."netAmount",
       t."discountAmount", t."scholarshipAmount", t."paidAmount", t."feeStructureId", t."dueDate", t."status",
       t."semesterId", t."createdAt"
FROM "tuitions" t
WHERE t."invoiceId" IS NULL;

-- Fail the whole migration if any tuition row was neither copied nor converted.
DO $$
DECLARE missing integer;
BEGIN
  SELECT count(*) INTO missing FROM "tuitions" t
  WHERE t."invoiceId" IS NOT NULL AND NOT EXISTS (SELECT 1 FROM "invoices" i WHERE i."id" = t."invoiceId");
  IF missing > 0 THEN RAISE EXCEPTION 'tuition rows point to missing invoices: %', missing; END IF;
END $$;

DROP TABLE "tuitions";

CREATE INDEX "invoices_feeStructureId_idx" ON "invoices"("feeStructureId");
ALTER TABLE "invoices"
  ADD CONSTRAINT "invoices_feeStructureId_fkey"
  FOREIGN KEY ("feeStructureId") REFERENCES "fee_structures"("id") ON DELETE SET NULL ON UPDATE CASCADE;
