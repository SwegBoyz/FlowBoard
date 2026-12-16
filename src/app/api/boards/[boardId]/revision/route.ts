import { auth } from "@/auth";
import { getDatabase } from "@/server/db/client";
import { rolesFor } from "@/features/membership/permissions";
export async function GET(
  _: Request,
  { params }: { params: Promise<{ boardId: string }> },
) {
  const id = (await auth())?.user?.id;
  const { boardId } = await params;
  const member = id
    ? await getDatabase().boardMember.findUnique({
        where: {
          boardId_userId: { boardId, userId: id },
          role: { in: rolesFor.view },
        },
        select: { board: { select: { version: true } } },
      })
    : null;
  return Response.json(
    member
      ? { version: member.board.version }
      : { error: "Board unavailable." },
    {
      status: member ? 200 : id ? 403 : 401,
      headers: { "Cache-Control": "private, no-store" },
    },
  );
}
