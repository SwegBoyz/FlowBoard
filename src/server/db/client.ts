import "server-only";

import { createDatabaseClient } from "@/server/db/create-client";

type DatabaseClient = ReturnType<typeof createDatabaseClient>;
let productionClient: DatabaseClient | undefined;
const globalForDatabase = globalThis as typeof globalThis & {
  flowboardDatabase?: DatabaseClient;
};

export function getDatabase() {
  if (process.env.NODE_ENV === "production") {
    return (productionClient ??= createDatabaseClient());
  }

  return (globalForDatabase.flowboardDatabase ??= createDatabaseClient());
}
