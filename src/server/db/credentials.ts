import "server-only";
import { createHash } from "node:crypto";
import type { Prisma } from "@/generated/prisma/client";
import bcrypt from "bcryptjs";
import { getDatabase } from "@/server/db/client";

// Prehash to a fixed-length ASCII input so bcrypt covers the entire UTF-8 password.
const digest = (value: string) =>
  createHash("sha256").update(value).digest("base64");
// Each Node worker has a finite bcrypt budget, including requests for different accounts.
let activePasswordJobs = 0;
async function passwordJob<T>(run: () => Promise<T>): Promise<T> {
  if (activePasswordJobs >= 4)
    throw new Error("Authentication temporarily busy.");
  activePasswordJobs++;
  try {
    return await run();
  } finally {
    activePasswordJobs--;
  }
}
export const hashPassword = (value: string) =>
  passwordJob(() => bcrypt.hash(digest(value), 12));
export const verifyPassword = (value: string, hash: string) =>
  passwordJob(() => bcrypt.compare(digest(value), hash));
export async function allowAttempt(
  scope: string,
  identity: string,
  limit: number,
  db: Pick<
    Prisma.TransactionClient,
    "authAttempt" | "$queryRaw"
  > = getDatabase(),
) {
  const key = digest(scope + "/" + identity);
  await db.authAttempt.deleteMany({
    where: { expiresAt: { lte: new Date() } },
  });
  const rows = await db.$queryRaw<{ count: number }[]>`
    INSERT INTO "AuthAttempt" ("key","count","expiresAt") VALUES (${key},1,now()+interval '15 minutes')
    ON CONFLICT ("key") DO UPDATE SET "count"="AuthAttempt"."count"+1
    WHERE "AuthAttempt"."count" < ${limit} RETURNING "count"`;
  return rows.length === 1;
}
