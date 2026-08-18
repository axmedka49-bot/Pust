-- AlterTable
ALTER TABLE "admission_applications" ADD COLUMN     "campusId" TEXT,
ADD COLUMN     "documents" JSONB,
ADD COLUMN     "guardians" JSONB;

-- CreateIndex
CREATE INDEX "admission_applications_campusId_idx" ON "admission_applications"("campusId");

-- AddForeignKey
ALTER TABLE "admission_applications" ADD CONSTRAINT "admission_applications_campusId_fkey" FOREIGN KEY ("campusId") REFERENCES "campuses"("id") ON DELETE SET NULL ON UPDATE CASCADE;
