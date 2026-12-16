BEGIN;
ALTER TABLE "User" ADD COLUMN "passwordHash" TEXT, ADD COLUMN "sessionVersion" INTEGER NOT NULL DEFAULT 0;
CREATE TABLE "AuthAttempt" ("key" TEXT PRIMARY KEY, "count" INTEGER NOT NULL, "expiresAt" TIMESTAMPTZ(3) NOT NULL);
CREATE INDEX "AuthAttempt_expiresAt_idx" ON "AuthAttempt" ("expiresAt");
COMMIT;
