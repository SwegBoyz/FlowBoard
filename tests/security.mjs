import assert from "node:assert/strict";
import test from "node:test";
import {
  readMembershipJson,
  BodyTooLarge,
} from "../src/server/services/bounded-json.ts";

test("Membership JSON limits count received bytes without a Content-Length header", async () => {
  const { Request, ReadableStream, TextEncoder } = globalThis;
  let cancelled = false;
  const chunk = new TextEncoder().encode("é".repeat(1024));
  const body = new ReadableStream({
    pull(controller) {
      controller.enqueue(chunk);
    },
    cancel() {
      cancelled = true;
    },
  });
  const request = new Request("http://localhost", {
    method: "POST",
    body,
    duplex: "half",
  });
  await assert.rejects(readMembershipJson(request), BodyTooLarge);
  assert.equal(cancelled, true);
  assert.deepEqual(
    await readMembershipJson(
      new Request("http://localhost", {
        method: "POST",
        body: '{"op":"leave"}',
      }),
    ),
    { op: "leave" },
  );
});

test("Password work has a bounded per-worker budget and releases capacity", async () => {
  const { registerHooks } = await import("node:module");
  const { URL } = await import("node:url");
  const src = new URL("../src/", import.meta.url);
  const hooks = registerHooks({
    resolve(spec, ctx, next) {
      return next(
        spec.startsWith("@/") ? new URL(spec.slice(2) + ".ts", src).href : spec,
        ctx,
      );
    },
  });
  try {
    const { hashPassword, verifyPassword } =
      await import("../src/server/db/credentials.ts");
    const work = Array.from({ length: 4 }, () => hashPassword("test-fixture"));
    await assert.rejects(hashPassword("test-fixture"), /temporarily busy/);
    const [hash] = await Promise.all(work);
    assert.ok(await verifyPassword("test-fixture", hash));
  } finally {
    hooks.deregister();
  }
});

test("production bootstrap rejects weak signing secrets and public plaintext origins", async () => {
  const { spawnSync } = await import("node:child_process");
  const { default: process } = await import("node:process");
  const env = {
    DATABASE_URL: "postgresql://localhost/release_test",
    AUTH_URL: "https://project.example",
    AUTH_SECRET: "short",
  };
  const start = () =>
    spawnSync(process.execPath, ["scripts/start-production.mjs"], {
      env,
      encoding: "utf8",
    });
  const weak = start();
  assert.equal(weak.status, 1);
  assert.match(weak.stderr, /at least 32 characters/);
  env.AUTH_SECRET = "s".repeat(32);
  env.AUTH_URL = "http://project.example";
  const plaintext = start();
  assert.equal(plaintext.status, 1);
  assert.match(plaintext.stderr, /HTTPS origin/);
});

test("registration diagnostics expose only the stage and bounded error codes", async () => {
  const { registrationDiagnostic } =
    await import("../src/server/services/auth-diagnostics.ts");
  const result = registrationDiagnostic("rate-limit", {
    code: "P2010",
    message: "password=private-secret",
    meta: {
      code: "42P01",
      message: "private@email.test",
      driverAdapterError: { cause: { originalCode: "42P01" } },
    },
    cause: { code: "private-secret" },
  });
  assert.deepEqual(result, {
    event: "registration.failed",
    step: "rate-limit",
    codes: ["P2010", "42P01"],
  });
  assert.deepEqual(
    registrationDiagnostic("password-hash", new Error("private-secret")).codes,
    [],
  );
});

test("session diagnostics safely distinguish database and cookie failures", async () => {
  const { sessionDiagnostic } =
    await import("../src/server/services/auth-diagnostics.ts");
  const diagnostic = sessionDiagnostic({
    cause: {
      err: {
        name: "PrismaClientKnownRequestError",
        code: "P2024",
        message: "database=password; user=private@example.test",
        meta: {
          driverAdapterError: {
            cause: { code: "53300", message: "private session token" },
          },
        },
      },
    },
  });
  assert.deepEqual(diagnostic, {
    event: "session.failed",
    codes: ["P2024", "53300"],
    causes: ["PrismaClientKnownRequestError"],
  });
  assert.deepEqual(
    sessionDiagnostic({
      cause: { err: new Error("no matching decryption secret") },
    }).causes,
    ["NoMatchingDecryptionSecret"],
  );
  assert.deepEqual(
    sessionDiagnostic({
      cause: { err: { name: "private@example.test", message: "secret" } },
    }),
    { event: "session.failed", codes: [], causes: [] },
  );
});
