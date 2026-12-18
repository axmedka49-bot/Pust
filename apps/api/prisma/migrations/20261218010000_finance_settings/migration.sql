CREATE TABLE "finance_settings" (
  "id" TEXT NOT NULL DEFAULT 'default',
  "autoBillOnRegistration" BOOLEAN NOT NULL DEFAULT true,
  "defaultInstallments" INTEGER NOT NULL DEFAULT 1,
  "dueDaysAfterRegistration" INTEGER NOT NULL DEFAULT 30,
  "cancelOnWithdrawal" BOOLEAN NOT NULL DEFAULT true,
  "rebillOnProgramChange" BOOLEAN NOT NULL DEFAULT true,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "finance_settings_pkey" PRIMARY KEY ("id")
);
