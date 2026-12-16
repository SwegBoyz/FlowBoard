import { recordActivity } from "@/server/services/activity";
import "server-only";
import { z } from "zod";
import { moveSchema } from "@/features/movement/model";
import { getDatabase } from "@/server/db/client";
import { authorizeWrite, BoardWriteError } from "@/server/services/board-write";
const request = z.object({
  boardId: z.string().min(1).max(255),
  version: z.number().int().nonnegative(),
  move: moveSchema,
});
const STEP = 1n << 32n,
  MAX = (1n << 63n) - 1n;
export async function persistMove(userId: string, input: unknown) {
  const { boardId, version, move } = request.parse(input);
  await getDatabase().$transaction(
    async (tx) => {
      await authorizeWrite(tx, boardId, userId, "move", version);
      const select = { id: true, position: true, archivedAt: true } as const;
      const rows =
        move.kind === "list"
          ? await tx.list.findMany({
              where: { boardId },
              select,
              orderBy: { position: "asc" },
            })
          : await tx.card.findMany({
              where: { boardId, listId: move.to },
              select,
              orderBy: { position: "asc" },
            });
      if (
        move.kind === "list" &&
        !rows.some((r) => r.id === move.id && !r.archivedAt)
      )
        throw new BoardWriteError("List unavailable.");
      const others = rows.filter((r) => r.id !== move.id);
      const index =
        move.beforeId === null
          ? others.length
          : others.findIndex((r) => r.id === move.beforeId && !r.archivedAt);
      if (index < 0) throw new BoardWriteError("Drop location unavailable.");
      let unchanged = false;
      if (move.kind === "list" || move.from === move.to) {
        const activeSiblings = rows.filter((r) => !r.archivedAt);
        const original = activeSiblings.findIndex((r) => r.id === move.id);
        unchanged =
          original >= 0 &&
          (activeSiblings[original + 1]?.id ?? null) === move.beforeId;
      }
      if (move.kind === "card") {
        const ids = [...new Set([move.from, move.to])];
        const lists = await tx.list.findMany({
          where: { id: { in: ids }, boardId, archivedAt: null },
          select: { id: true, title: true, completesCards: true },
        });
        const card = await tx.card.findFirst({
          where: { id: move.id, boardId, listId: move.from, archivedAt: null },
          select: { title: true, completedAt: true },
        });
        const from = lists.find((l) => l.id === move.from),
          to = lists.find((l) => l.id === move.to);
        if (!card || !from || !to)
          throw new BoardWriteError("Card or list unavailable.");
        if (unchanged) return;
        await recordActivity(
          tx,
          boardId,
          userId,
          "MOVED",
          "CARD",
          move.id,
          from.id === to.id
            ? `reordered ${card.title} in ${to.title}`
            : `moved ${card.title} from ${from.title} to ${to.title}`,
          { fromListId: from.id, toListId: to.id },
        );
        if (!card.completedAt && !from.completesCards && to.completesCards)
          await recordActivity(
            tx,
            boardId,
            userId,
            "UPDATED",
            "CARD",
            move.id,
            `completed ${card.title} by moving it into ${to.title}`,
            { event: "card.completed" },
          );
      }
      if (unchanged) return;
      const low = others[index - 1]?.position ?? 0n,
        high = others[index]?.position;
      async function place(id: string, position: bigint) {
        if (move.kind === "list")
          await tx.list.update({ where: { id, boardId }, data: { position } });
        else
          await tx.card.update({
            where: { id, boardId },
            data: { listId: move.to, position },
          });
      }
      const rank = high === undefined ? low + STEP : low + (high - low) / 2n;
      if (rank > low && rank <= MAX) {
        await place(move.id, rank);
        return;
      }
      // Reserve both existing and final ranks before parking rows. PostgreSQL
      // enforces sibling uniqueness at each UPDATE, including archived siblings.
      const order = others.map((r) => r.id);
      order.splice(index, 0, move.id);
      const reserved = new Set([
        ...rows.map((r) => r.position),
        ...order.map((_, i) => BigInt(i + 1) * STEP),
      ]);
      let temporary = 1n;
      for (const row of rows) {
        while (reserved.has(temporary)) temporary++;
        await place(row.id, temporary++);
      }
      for (const [i, id] of order.entries())
        await place(id, BigInt(i + 1) * STEP);
    },
    { timeout: 30000 },
  );
}
