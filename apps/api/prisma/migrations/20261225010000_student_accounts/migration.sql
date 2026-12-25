-- Accounts created with a shared starting password must choose their own at first sign-in.
ALTER TABLE "users" ADD COLUMN "mustChangePassword" BOOLEAN NOT NULL DEFAULT false;

-- One faculty per code and per name, however they are capitalised or spaced at the ends.
CREATE UNIQUE INDEX "faculties_code_lower_key" ON "faculties" (lower(btrim("code")));
CREATE UNIQUE INDEX "faculties_name_lower_key" ON "faculties" (lower(btrim("name")));
