import assert from "node:assert/strict";
import test from "node:test";
import { registerHooks } from "node:module";
import { URL } from "node:url";
import process from "node:process";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client.ts";
import { assertTestDatabase } from "./support/database.mjs";
const src = new URL("../src/", import.meta.url);
registerHooks({
  resolve(spec, context, next) {
    return next(
      spec.startsWith("@/") ? new URL(spec.slice(2) + ".ts", src).href : spec,
      context,
    );
  },
});
test("readiness uses the application schema and still rejects a missing Board table", async () => {
  const db = new PrismaClient({
    adapter: new PrismaPg({
      connectionString: process.env.DATABASE_URL,
      max: 1,
    }),
  });
  const previousClient = globalThis.flowboardDatabase;
  const previousEnvironment = process.env.NODE_ENV;
  let renamed = false;
  try {
    await assertTestDatabase(db);
    globalThis.flowboardDatabase = db;
    process.env.NODE_ENV = "test";
    const { GET } = await import("../src/app/api/health/route.ts");
    await db.$executeRaw`SET search_path TO pg_catalog`;
    // This is the old readiness query. Restricted search paths cannot resolve it.
    await assert.rejects(db.$queryRaw`SELECT 1 FROM "Board" LIMIT 1`);
    let response = await GET();
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { status: "ready" });
    assert.equal(response.headers.get("Cache-Control"), "no-store");
    await db.$executeRaw`ALTER TABLE public."Board" RENAME TO "Board_health_test"`;
    renamed = true;
    response = await GET();
    assert.equal(response.status, 503);
    assert.deepEqual(await response.json(), { status: "unavailable" });
    assert.equal(response.headers.get("Cache-Control"), "no-store");
    await db.$executeRaw`ALTER TABLE public."Board_health_test" RENAME TO "Board"`;
    renamed = false;
    assert.equal((await GET()).status, 200);
  } finally {
    if (renamed)
      await db.$executeRaw`ALTER TABLE public."Board_health_test" RENAME TO "Board"`;
    await db.$executeRaw`RESET search_path`;
    globalThis.flowboardDatabase = previousClient;
    if (previousEnvironment === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = previousEnvironment;
    await db.$disconnect();
  }
});
