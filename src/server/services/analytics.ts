import { completionPercentage } from "@/lib/completion";
import "server-only";
import { getDatabase } from "@/server/db/client";
import { requireBoardPermission } from "@/server/services/permission";
import type { CardPriority, Prisma } from "@/generated/prisma/client";

const priorities: CardPriority[] = ["URGENT", "HIGH", "MEDIUM", "LOW", "NONE"];
const day = 86400000;
type Bucket = {
  listId: string;
  priority: CardPriority;
  total: number;
  completed: number;
  inProgress: number;
  overdue: number;
};
export function projectAnalytics(
  actor: string,
  boardId: string,
  asOf = new Date(),
) {
  return getDatabase().$transaction(
    async (tx) => {
      await requireBoardPermission(tx, actor, boardId, "analytics");
      return readAnalyticsSnapshot(tx, boardId, asOf);
    },
    { isolationLevel: "RepeatableRead" },
  );
}
export async function readAnalyticsSnapshot(
  tx: Prisma.TransactionClient,
  boardId: string,
  asOf: Date,
  view: "analytics" | "summary" = "analytics",
) {
  const today = new Date(asOf);
  today.setUTCHours(0, 0, 0, 0);
  const end = new Date(+today + 14 * day);
  const board = await tx.board.findUniqueOrThrow({
    where: { id: boardId },
    select: { title: true, version: true },
  });
  const lists =
    view === "summary"
      ? []
      : await tx.list.findMany({
          where: { boardId, archivedAt: null },
          orderBy: { position: "asc" },
          select: { id: true, title: true },
        });
  const buckets = await tx.$queryRaw<Bucket[]>`
        SELECT c."listId", c.priority, count(*)::int AS total,
          (count(*) FILTER (WHERE c."completedAt" IS NOT NULL OR l."completesCards"))::int AS completed,
          (count(*) FILTER (WHERE c."completedAt" IS NULL AND l."tracksProgress"))::int AS "inProgress",
          (count(*) FILTER (WHERE c."completedAt" IS NULL AND NOT l."completesCards"
                              AND c."dueAt" < ${today}))::int AS overdue
        FROM "Card" c
        JOIN "List" l ON l.id = c."listId" AND l."boardId" = c."boardId"
        WHERE c."boardId" = ${boardId} AND c."archivedAt" IS NULL AND l."archivedAt" IS NULL
        GROUP BY c."listId", c.priority
      `;
  const open = {
    boardId,
    archivedAt: null,
    completedAt: null,
    list: { archivedAt: null, completesCards: false },
  };
  const members = await tx.boardMember.findMany({
    where: { boardId },
    select: {
      user: { select: { id: true, name: true, email: true } },
      _count: { select: { assignments: { where: { card: open } } } },
    },
  });
  const deadlines = await tx.card.findMany({
    where: { ...open, dueAt: { gte: today, lt: end } },
    orderBy: [{ dueAt: "asc" }, { id: "asc" }],
    take: 8,
    select: { id: true, listId: true, title: true, dueAt: true },
  });
  const history =
    view === "summary"
      ? []
      : await tx.$queryRaw<{ date: string; count: number }[]>`
        SELECT to_char("createdAt" AT TIME ZONE 'UTC', 'YYYY-MM-DD') AS date, count(*)::int AS count
        FROM "ActivityLog"
        WHERE "boardId" = ${boardId} AND "createdAt" >= ${new Date(+today - 29 * day)} AND "createdAt" <= ${asOf}
          AND action = 'UPDATED' AND "entityType" = 'CARD' AND metadata->>'event' = 'card.completed'
        GROUP BY 1 ORDER BY 1
      `;
  // Only draw a trend between observed completion days. Missing interior days
  // have zero matching events in the grouped database result.
  const dailyCounts = new Map(history.map((h) => [h.date, h.count]));
  const days = [];
  if (history.length) {
    const first = Date.parse(history[0].date),
      last = Date.parse(history[history.length - 1].date);
    for (let time = first; time <= last; time += day) {
      const date = new Date(time).toISOString().slice(0, 10);
      days.push({ date, count: dailyCounts.get(date) ?? 0 });
    }
  }
  const totals = {
    total: 0,
    completed: 0,
    pending: 0,
    inProgress: 0,
    overdue: 0,
    percentage: 0,
  };
  const listCounts = new Map<string, number>(),
    priorityCounts = new Map<CardPriority, number>();
  for (const row of buckets) {
    totals.total += row.total;
    totals.completed += row.completed;
    totals.inProgress += row.inProgress;
    totals.overdue += row.overdue;
    listCounts.set(row.listId, (listCounts.get(row.listId) ?? 0) + row.total);
    priorityCounts.set(
      row.priority,
      (priorityCounts.get(row.priority) ?? 0) + row.total,
    );
  }
  totals.pending = totals.total - totals.completed - totals.inProgress;
  totals.percentage = completionPercentage(totals.completed, totals.total);
  return {
    board,
    today: today.toISOString().slice(0, 10),
    totals,
    priorities: priorities.map((priority) => ({
      priority,
      count: priorityCounts.get(priority) ?? 0,
    })),
    lists: lists.map((l) => ({ ...l, count: listCounts.get(l.id) ?? 0 })),
    workload: members
      .map(({ user, _count }) => ({
        id: user.id,
        name: user.name || user.email || "Board member",
        count: _count.assignments,
      }))
      .sort(
        (a, b) =>
          b.count - a.count ||
          a.name.localeCompare(b.name) ||
          a.id.localeCompare(b.id),
      ),
    deadlines: deadlines.map((c) => ({
      ...c,
      date: c.dueAt!.toISOString().slice(0, 10),
    })),
    history: days,
  };
}
