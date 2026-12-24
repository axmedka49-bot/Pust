-- Attendance can be stopped for students who have paid nothing, and results can open in two steps:
-- interim marks after a share of the fees is paid, final results after the whole balance.
ALTER TYPE "ClearancePurpose" ADD VALUE IF NOT EXISTS 'ATTENDANCE';
ALTER TABLE "clearance_policies" ADD COLUMN "minPaidPercent" DOUBLE PRECISION NOT NULL DEFAULT 0;
