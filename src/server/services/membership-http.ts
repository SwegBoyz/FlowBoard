import "server-only";
import { BodyTooLarge, readMembershipJson } from "./bounded-json";
import { auth } from "@/auth";
import { ZodError } from "zod";
import { MembershipError } from "@/server/services/membership";
import { PermissionError } from "@/server/services/permission";
export async function membershipRequest(
  request: Request,
  run: (userId: string, input: unknown) => Promise<unknown>,
) {
  const json = (body: unknown, status = 200) =>
    Response.json(body, {
      status,
      headers: { "Cache-Control": "private, no-store" },
    });
  try {
    const actor = (await auth())?.user?.id;
    if (!actor) return json({ error: "Sign in to continue." }, 401);
    let input: unknown;
    if (request.method === "POST") {
      if (
        request.headers.get("origin") !==
        new URL(process.env.AUTH_URL || request.url).origin
      )
        return json({ error: "Request origin unavailable." }, 403);
      if (
        request.headers.get("content-type")?.split(";")[0] !==
        "application/json"
      )
        return json({ error: "Expected JSON." }, 415);
      try {
        input = await readMembershipJson(request);
      } catch (error) {
        if (error instanceof BodyTooLarge)
          return json({ error: "Request too large." }, 413);
        return json({ error: "Invalid request." }, 400);
      }
    }
    return json(await run(actor, input));
  } catch (e) {
    if (e instanceof PermissionError) return json({ error: e.message }, 403);
    if (e instanceof MembershipError) return json({ error: e.message }, 409);
    if (e instanceof ZodError)
      return json(
        { error: "Check the email, role, and requested action." },
        400,
      );
    return json(
      { error: "Could not complete the request. Refresh and try again." },
      500,
    );
  }
}
