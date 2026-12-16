import { createHash } from "node:crypto";
export function summaryDataHash(
  today: string,
  facts: object,
  evidence: readonly object[],
) {
  return createHash("sha256")
    .update(JSON.stringify({ format: 1, today, facts, evidence }))
    .digest("hex");
}
