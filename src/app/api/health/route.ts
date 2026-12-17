import { databaseErrorCodes } from "@/server/db/error-codes";
import { getDatabase } from "@/server/db/client";
export const dynamic = "force-dynamic";
export async function GET() {
  const headers = { "Cache-Control": "no-store" };
  try {
    await getDatabase().board.findFirst({ select: { id: true } });
    return Response.json({ status: "ready" }, { headers });
  } catch (error) {
    console.error("[health]", {
      event: "readiness.failed",
      codes: databaseErrorCodes(error),
    });
    return Response.json({ status: "unavailable" }, { status: 503, headers });
  }
}
