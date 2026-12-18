-- An application can name the batch the student joins when approved.
ALTER TABLE "admission_applications" ADD COLUMN "batchId" TEXT;
CREATE INDEX "admission_applications_batchId_idx" ON "admission_applications"("batchId");
ALTER TABLE "admission_applications"
  ADD CONSTRAINT "admission_applications_batchId_fkey"
  FOREIGN KEY ("batchId") REFERENCES "batches"("id") ON DELETE SET NULL ON UPDATE CASCADE;
