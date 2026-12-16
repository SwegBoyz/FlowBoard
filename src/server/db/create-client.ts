import "server-only";

import { PrismaPg } from "@prisma/adapter-pg";

import { PrismaClient } from "../../generated/prisma/client.ts";
import { databaseUrlSchema } from "../validation/database.ts";

export function createDatabaseClient() {
  const connectionString = databaseUrlSchema.parse(process.env.DATABASE_URL);

  return new PrismaClient({
    adapter: new PrismaPg({ connectionString, options: "-c timezone=UTC" }),
    omit: { user: { passwordHash: true } },
  });
}
