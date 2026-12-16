import assert from "node:assert/strict";
import process from "node:process";
import { URL } from "node:url";
export async function assertTestDatabase(db) {
  const url = new URL(process.env.DATABASE_URL);
  assert.equal(
    url.hostname,
    "127.0.0.1",
    "Use the isolated FlowBoard test runner",
  );
  const token = process.env.FLOWBOARD_TEST_RUN;
  assert.match(
    token ?? "",
    /^[0-9a-f]{64}$/,
    "Use pnpm test:integration or pnpm test:e2e",
  );
  const rows = await db.$queryRaw`SELECT token FROM flowboard_test_identity`;
  assert.equal(rows[0]?.token, token, "Database is not owned by this test run");
}
