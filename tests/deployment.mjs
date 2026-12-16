// Read-only deployment check for the seeded PostgreSQL service in CI.
import assert from "node:assert/strict";
import { createDatabaseClient } from "../src/server/db/create-client.ts";
const db = createDatabaseClient();
try {
  const [session] =
    await db.$queryRaw`SELECT current_setting('TimeZone') AS zone`;
  assert.equal(session.zone, "UTC");
  const card = await db.card.findFirstOrThrow({
    where: { boardId: "flowboard-product-launch", dueAt: { not: null } },
    select: { dueAt: true },
  });
  assert.match(card.dueAt.toISOString(), /T00:00:00\.000Z$/);
} finally {
  await db.$disconnect();
}
