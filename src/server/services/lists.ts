import { copyCards } from "@/server/db/copy-cards";
import {
  authorizeWrite,
  BoardWriteError as ListError,
} from "@/server/services/board-write";
import "server-only";
import { z } from "zod";
import { getDatabase } from "@/server/db/client";

export const listOperation = z.enum([
  "create",
  "rename",
  "archive",
  "restore",
  "delete",
  "duplicate",
  "collapse",
  "expand",
  "left",
  "right",
  "complete",
  "uncomplete",
  "progress",
  "unprogress",
]);
type Operation = z.infer<typeof listOperation>;
const step = 1n << 32n;
const validTitle = z.string().trim().min(1).max(120);
export { BoardWriteError as ListError } from "@/server/services/board-write";
export function mutateList(
  userId: string,
  boardId: string,
  listId: string,
  op: Operation,
  title: unknown,
) {
  return getDatabase().$transaction(
    async (tx) => {
      await authorizeWrite(tx, boardId, userId, "lists");
      const lists = await tx.list.findMany({
        where: { boardId },
        orderBy: { position: "asc" },
      });
      const tail = (lists.at(-1)?.position ?? 0n) + step;
      if (op === "create" || op === "rename") {
        const parsed = validTitle.safeParse(title);
        if (!parsed.success)
          throw new ListError("Use a list name between 1 and 120 characters.");
        if (op === "create") {
          await tx.list.create({
            data: { boardId, title: parsed.data, position: tail },
          });
          return;
        }
      }
      const list = lists.find((item) => item.id === listId);
      if (
        !list ||
        Boolean(list.archivedAt) !== (op === "restore" || op === "delete")
      )
        throw new ListError("This list is unavailable for that change.");
      const where = { boardId_id: { boardId, id: list.id } };
      switch (op) {
        case "rename":
          await tx.list.update({
            where,
            data: { title: validTitle.parse(title) },
          });
          break;
        case "delete":
          await tx.list.delete({ where });
          break;
        case "restore":
        case "archive":
          await tx.list.update({
            where,
            data: { archivedAt: op === "archive" ? new Date() : null },
          });
          break;
        case "progress":
        case "unprogress":
          if (list.completesCards)
            throw new ListError("Clear the completed-list designation first.");
          await tx.list.update({
            where,
            data: { tracksProgress: op === "progress" },
          });
          break;
        case "complete":
        case "uncomplete":
          await tx.list.update({
            where,
            data: {
              completesCards: op === "complete",
              ...(op === "complete" ? { tracksProgress: false } : {}),
            },
          });
          break;
        case "collapse":
        case "expand":
          await tx.list.update({
            where,
            data: { isCollapsed: op === "collapse" },
          });
          break;
        case "duplicate": {
          const copy = await tx.list.create({
            data: {
              boardId,
              position: tail,
              title: Array.from(list.title).slice(0, 113).join("") + " (copy)",
              tracksProgress: list.tracksProgress,
              completesCards: list.completesCards,
              isCollapsed: list.isCollapsed,
            },
          });
          await copyCards(tx, boardId, list.id, copy.id, userId);
          break;
        }
        case "left":
        case "right": {
          const active = lists.filter((item) => !item.archivedAt);
          const neighbor =
            active[
              active.findIndex((item) => item.id === list.id) +
                (op === "left" ? -1 : 1)
            ];
          if (!neighbor)
            throw new ListError("The list is already at that edge.");
          // Park one row at an unused rank to preserve the unique index during the swap.
          await tx.list.update({ where, data: { position: tail } });
          await tx.list.update({
            where: { boardId_id: { boardId, id: neighbor.id } },
            data: { position: list.position },
          });
          await tx.list.update({
            where,
            data: { position: neighbor.position },
          });
          break;
        }
      }
    },
    { timeout: 30000 },
  );
}
