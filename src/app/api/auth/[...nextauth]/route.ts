import { NextRequest } from "next/server";
import { handlers } from "@/auth";
import { BodyTooLarge, readBoundedBody } from "@/server/services/bounded-json";

export const GET = handlers.GET;
export async function POST(request: NextRequest) {
  let body;
  try {
    body = await readBoundedBody(request, 16384);
  } catch (error) {
    return Response.json(
      { error: "Invalid authentication request." },
      {
        status: error instanceof BodyTooLarge ? 413 : 400,
        headers: { "Cache-Control": "no-store" },
      },
    );
  }
  return handlers.POST(
    new NextRequest(request.url, {
      method: "POST",
      headers: request.headers,
      body,
      signal: request.signal,
    }),
  );
}
