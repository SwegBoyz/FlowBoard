ALTER TABLE "AISummary" ADD COLUMN "dataHash" VARCHAR(64);
CREATE UNIQUE INDEX "AISummary_boardId_dataHash_key" ON "AISummary" ("boardId","dataHash");
CREATE TABLE "SummaryLease" (
 "boardId" TEXT PRIMARY KEY REFERENCES "Board"(id) ON DELETE CASCADE ON UPDATE CASCADE,
 token TEXT NOT NULL, "expiresAt" TIMESTAMPTZ(3) NOT NULL
);
