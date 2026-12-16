import { URL } from "node:url";
/** @param {{ AUTH_SECRET?: string, AUTH_URL?: string }} environment */
export function validateProductionAuth({ AUTH_SECRET, AUTH_URL }) {
  if ((AUTH_SECRET?.trim().length ?? 0) < 32)
    throw Error(
      "Set AUTH_SECRET to a random secret of at least 32 characters.",
    );
  const origin = URL.parse(AUTH_URL ?? "");
  if (
    !origin ||
    !["http:", "https:"].includes(origin.protocol) ||
    origin.origin !== AUTH_URL?.replace(/\/$/, "")
  )
    throw Error("Set AUTH_URL to the canonical application origin.");
  if (
    origin.protocol !== "https:" &&
    !["localhost", "127.0.0.1", "[::1]"].includes(origin.hostname)
  )
    throw Error("Set AUTH_URL to an HTTPS origin outside local development.");
}
