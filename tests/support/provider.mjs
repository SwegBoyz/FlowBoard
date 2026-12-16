import process from "node:process";
import { setTimeout } from "node:timers";
const { Response } = globalThis;
if (
  !process.env.FLOWBOARD_TEST_RUN ||
  process.env.OPENAI_API_KEY !== "flowboard-test-only"
)
  throw Error("Test environment required");
const real = globalThis.fetch;
globalThis.fetch = async (u, o) => {
  const url = typeof u === "string" ? u : (u.url ?? String(u));
  if (!url.startsWith("https://api.openai.com/")) return real(u, o);
  if (url !== "https://api.openai.com/v1/responses")
    throw Error("unexpected provider path");
  const body = JSON.parse(o?.body ?? (await u.text())),
    data = JSON.parse(body.input);
  if (data.metrics.urgent)
    return Response.json(
      { error: { message: "Simulated provider outage" } },
      { status: 503 },
    );
  const report = { health: "ON_TRACK" };
  for (const key of Object.keys(body.text.format.schema.properties).filter(
    (x) => x !== "health",
  ))
    report[key] = data.evidence
      .filter((e) => e.allowed.includes(key))
      .slice(0, 2)
      .map((e) => e.id);
  await new Promise((r) => setTimeout(r, 450));
  return Response.json({
    id: "resp_test",
    object: "response",
    status: "completed",
    output: [
      {
        id: "msg_test",
        type: "message",
        role: "assistant",
        status: "completed",
        content: [
          {
            type: "output_text",
            annotations: [],
            text: JSON.stringify(report),
          },
        ],
      },
    ],
  });
};
// The test backend multiplexes a single embedded PostgreSQL session.
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const pg = createRequire(require.resolve("@prisma/adapter-pg"))("pg");
const BasePool = pg.Pool;
let shared;
pg.Pool = class {
  constructor(options) {
    return (shared ??= new BasePool({ ...options, max: 1 }));
  }
};
