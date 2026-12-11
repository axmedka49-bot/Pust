-- Published results change only through an approved request; the earlier values are kept.
CREATE TYPE "ResultChangeKind" AS ENUM ('CORRECTION', 'SUPPLEMENTARY');
CREATE TYPE "ResultChangeStatus" AS ENUM ('PENDING', 'APPLIED', 'REJECTED');

CREATE TABLE "result_versions" (
  "id" TEXT NOT NULL,
  "gradeId" TEXT NOT NULL,
  "version" INTEGER NOT NULL,
  "kind" "ResultChangeKind" NOT NULL,
  "status" "ResultChangeStatus" NOT NULL DEFAULT 'PENDING',
  "reason" TEXT NOT NULL,
  "examDate" TIMESTAMP(3),
  "previous" JSONB NOT NULL,
  "proposed" JSONB NOT NULL,
  "requestedBy" TEXT NOT NULL,
  "decidedBy" TEXT,
  "decidedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "result_versions_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "result_versions_gradeId_version_key" ON "result_versions"("gradeId", "version");

ALTER TABLE "result_versions" ADD CONSTRAINT "result_versions_gradeId_fkey"
  FOREIGN KEY ("gradeId") REFERENCES "assessment_grades"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Highest total a supplementary exam can give. Empty means no limit.
ALTER TABLE "registration_policies" ADD COLUMN "supplementaryMaxScore" INTEGER;
