import { cpSync, existsSync, rmSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { createRequire } from "node:module";
import process from "node:process";
const require = createRequire(import.meta.url);
const result = spawnSync(
  process.execPath,
  [require.resolve("next/dist/bin/next"), "build"],
  {
    stdio: "inherit",
    env: { ...process.env, FLOWBOARD_BUILD_OUTPUT: "standalone" },
  },
);
if (result.error) throw result.error;
if (result.status !== 0) process.exit(result.status ?? 1);
const output = ".next/standalone";
for (const name of [
  ".env",
  ".env.production",
  ".env.local",
  ".env.production.local",
])
  rmSync(output + "/" + name, { force: true });
cpSync(".next/static", output + "/.next/static", { recursive: true });
if (existsSync("public"))
  cpSync("public", output + "/public", { recursive: true });
