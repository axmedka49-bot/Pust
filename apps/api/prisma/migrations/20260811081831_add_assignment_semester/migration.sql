-- AlterTable
ALTER TABLE "assignments" ADD COLUMN     "semesterId" TEXT;

-- CreateIndex
CREATE INDEX "assignments_semesterId_idx" ON "assignments"("semesterId");

-- AddForeignKey
ALTER TABLE "assignments" ADD CONSTRAINT "assignments_semesterId_fkey" FOREIGN KEY ("semesterId") REFERENCES "semesters"("id") ON DELETE SET NULL ON UPDATE CASCADE;
