import "server-only";
import type {
  ActivityAction,
  ActivityEntityType,
  Prisma,
} from "@/generated/prisma/client";
import { getDatabase } from "@/server/db/client";
import { requireBoardPermission } from "@/server/services/permission";

// Only mutation services call this helper. Persist a bounded display snapshot,
// never raw request objects, comment bodies, invitation addresses or tokens.
export function recordActivity(
  tx: Prisma.TransactionClient,
  boardId: string,
  actorId: string,
  action: ActivityAction,
  entityType: ActivityEntityType,
  entityId: string,
  description: string,
  context: {
    event?: "card.completed";
    fromListId?: string;
    toListId?: string;
    previousDueDate?: string | null;
    dueDate?: string | null;
  } = {},
) {
  return tx.activityLog.create({
    data: {
      boardId,
      actorId,
      action,
      entityType,
      entityId,
      metadata: { description: description.slice(0, 700), ...context },
    },
    select: { id: true },
  });
}
export function activityPage(actor: string, boardId: string, cursor?: string) {
  return getDatabase().$transaction(
    async (tx) => {
      await requireBoardPermission(tx, actor, boardId, "view");
      const board = await tx.board.findUniqueOrThrow({
        where: { id: boardId },
        select: { title: true, version: true },
      });
      const anchor =
        typeof cursor === "string" && cursor && cursor.length <= 255
          ? await tx.activityLog.findFirst({
              where: { boardId, id: cursor },
              select: { createdAt: true, id: true },
            })
          : null;
      if (cursor && !anchor) return { board, items: [], next: null };
      const rows = await tx.activityLog.findMany({
        where: {
          boardId,
          ...(anchor
            ? {
                OR: [
                  { createdAt: { lt: anchor.createdAt } },
                  { createdAt: anchor.createdAt, id: { lt: anchor.id } },
                ],
              }
            : {}),
        },
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        take: 26,
        select: {
          id: true,
          createdAt: true,
          entityType: true,
          action: true,
          metadata: true,
          actor: { select: { id: true, name: true } },
        },
      });
      const items = rows.slice(0, 25).map(({ metadata, ...row }) => ({
        ...row,
        description:
          metadata &&
          typeof metadata === "object" &&
          !Array.isArray(metadata) &&
          typeof metadata.description === "string"
            ? metadata.description
            : `${row.action.toLowerCase()} a ${row.entityType.toLowerCase().replaceAll("_", " ")}`,
      }));
      return { board, items, next: rows.length > 25 ? items[24].id : null };
    },
    { isolationLevel: "RepeatableRead" },
  );
}
