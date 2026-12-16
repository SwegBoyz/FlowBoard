import { auth } from "@/auth";
import { searchCards } from "@/server/services/search";
export async function GET(request: Request) {
  const user = (await auth())?.user?.id;
  if (!user) return new Response(null, { status: 401 });
  const query = new URL(request.url).searchParams.get("q")?.trim();
  if (!query || query.length > 120) return new Response(null, { status: 400 });
  return Response.json(await searchCards(user, query), {
    headers: { "Cache-Control": "private, no-store" },
  });
}
