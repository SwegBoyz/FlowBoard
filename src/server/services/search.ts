import "server-only";
import { getDatabase } from "@/server/db/client";
import { rolesFor } from "@/features/membership/permissions";

export async function searchCards(userId: string, query: string) {
  const term = {
    contains: query.replace(/[\\%_]/g, "\\$&"),
    mode: "insensitive" as const,
  };
  return getDatabase().card.findMany({
    where: {
      archivedAt: null,
      list: {
        archivedAt: null,
        board: {
          archivedAt: null,
          members: { some: { userId, role: { in: rolesFor.view } } },
        },
      },
      OR: [
        { title: term },
        { description: term },
        { labels: { some: { label: { name: term } } } },
        {
          assignments: {
            some: {
              member: { user: { OR: [{ name: term }, { email: term }] } },
            },
          },
        },
      ],
    },
    select: {
      id: true,
      title: true,
      boardId: true,
      listId: true,
      list: { select: { title: true, board: { select: { title: true } } } },
    },
    orderBy: [{ updatedAt: "desc" }, { id: "asc" }],
    take: 25,
  });
}
