import { seedLargeBoard } from "./support/large-board.mjs";
import process from "node:process";
import { randomBytes } from "node:crypto";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { createServer } from "node:net";
import { PGlite } from "@electric-sql/pglite";
import { PGLiteSocketServer } from "@electric-sql/pglite-socket";
const mode = process.argv[2] ?? "all",
  integrationSuites = [
    "health",
    "movement",
    "activity",
    "analytics",
    "summary",
    "board-access",
    "crud",
  ];
if (!["all", "integration", "e2e", ...integrationSuites].includes(mode))
  throw Error("Unknown test suite");
const db = await PGlite.create();
const socket = new PGLiteSocketServer({
  db,
  host: "127.0.0.1",
  port: 0,
  maxConnections: 32,
});
let app;
try {
  await socket.start();
  const token = randomBytes(32).toString("hex");
  const listener = createServer();
  listener.listen(0, "127.0.0.1");
  await once(listener, "listening");
  const port = listener.address().port;
  await new Promise((resolve) => listener.close(resolve));
  const origin = "http://127.0.0.1:" + port;
  const env = {
    ...process.env,
    DATABASE_URL:
      "postgresql://postgres@" +
      socket.getServerConn() +
      "/postgres?sslmode=disable",
    AUTH_URL: origin,
    AUTH_SECRET: randomBytes(32).toString("hex"),
    FLOWBOARD_TEST_URL: origin,
    FLOWBOARD_TEST_RUN: token,
    OPENAI_API_KEY: "flowboard-test-only",
  };
  async function run(cmd, args) {
    const child = spawn(cmd, args, { env, stdio: "inherit" });
    const [code] = await once(child, "exit");
    if (code !== 0) throw Error(cmd + " " + args.join(" ") + " exited " + code);
  }
  if (mode === "all") {
    await run("pnpm", ["test:unit"]);
    await run("pnpm", ["test:security"]);
  }
  await run("pnpm", ["db:migrate"]);
  await db.exec("CREATE TABLE flowboard_test_identity(token text NOT NULL)");
  await db.query("INSERT INTO flowboard_test_identity VALUES ($1)", [token]);

  const needsApp = ["all", "integration", "board-access", "e2e"].includes(mode);
  if (needsApp) {
    await run("pnpm", ["build"]);
    app = spawn(
      process.execPath,
      [
        "--import",
        "./tests/support/provider.mjs",
        "node_modules/next/dist/bin/next",
        "start",
        "-H",
        "127.0.0.1",
        "-p",
        String(port),
      ],
      { env, stdio: ["ignore", "pipe", "inherit"] },
    );
    let started = false;
    for await (const chunk of app.stdout.iterator({ destroyOnReturn: false })) {
      process.stdout.write(chunk);
      if (chunk.toString().includes("Ready")) {
        started = true;
        break;
      }
    }
    if (!started) throw Error("Test server failed to start");
    app.stdout.pipe(process.stdout);
  }
  if (mode !== "e2e") {
    const suites = integrationSuites.includes(mode)
      ? [mode]
      : integrationSuites;
    for (const test of suites)
      await run(process.execPath, [
        "--conditions=react-server",
        "--test",
        "tests/" + test + ".mjs",
      ]);
  }
  if (mode === "all" || mode === "e2e") {
    await seedLargeBoard(db);
    await run("pnpm", ["exec", "playwright", "test"]);
  }
} finally {
  if (app && app.exitCode === null && app.signalCode === null) {
    const exit = once(app, "exit");
    app.kill();
    await exit;
  }
  await socket.stop();
  await db.close();
}
