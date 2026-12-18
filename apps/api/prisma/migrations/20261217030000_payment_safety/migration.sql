-- Payment safety: cash, cashier, stored sequential numbers, reversals and student credit.
ALTER TYPE "PaymentMethod" ADD VALUE IF NOT EXISTS 'CASH';
ALTER TYPE "PaymentMethod" ADD VALUE IF NOT EXISTS 'STUDENT_CREDIT';
