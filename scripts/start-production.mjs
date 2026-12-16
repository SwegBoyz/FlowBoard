import { validateProductionAuth } from "../src/server/validation/production-auth.mjs";
import process from "node:process";
import { URL } from "node:url";
const { DATABASE_URL, AUTH_SECRET, AUTH_URL } = process.env;
if (!/^postgres(?:ql)?:$/.test(URL.parse(DATABASE_URL ?? "")?.protocol ?? ""))
  throw Error("Set DATABASE_URL to a PostgreSQL connection URL.");
validateProductionAuth({ AUTH_SECRET, AUTH_URL });
await import("../.next/standalone/server.js");
