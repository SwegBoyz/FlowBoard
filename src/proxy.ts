import { NextResponse, type NextRequest } from "next/server";

// Server Actions and JSON routes are same-origin browser operations. Auth.js
// also retains its own CSRF token checks on browser authentication endpoints.
export function proxy(request: NextRequest) {
  if (request.method !== "POST") return NextResponse.next();
  const canonical =
    process.env.AUTH_URL ||
    (process.env.NODE_ENV !== "production" ? request.url : undefined);
  if (
    !canonical ||
    request.headers.get("origin") !== URL.parse(canonical)?.origin
  )
    return Response.json(
      { error: "Request origin unavailable." },
      { status: 403, headers: { "Cache-Control": "no-store" } },
    );
  return NextResponse.next();
}
export const config = {
  matcher: ["/((?!_next/static|_next/image|icon.svg).*)"],
};
