import "dotenv/config";
import { defineConfig } from "prisma/config";
import { databaseUrlSchema } from "./src/server/validation/database";

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
    seed: "node --conditions=react-server prisma/seed.ts",
  },
  datasource: {
    // Generation and schema validation work even when PostgreSQL is unconfigured.
    url:
      process.env.DATABASE_URL === undefined
        ? undefined
        : databaseUrlSchema.parse(process.env.DATABASE_URL),
  },
});
