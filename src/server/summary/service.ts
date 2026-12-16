import "server-only";
import { randomUUID } from "node:crypto";
import { getDatabase } from "@/server/db/client";
import { allowAttempt } from "@/server/db/credentials";
import {
  requireBoardPermission,
  lockBoard,
} from "@/server/services/permission";
import { summaryContext } from "@/server/summary/context";
import {
  groundReport,
  interpret,
  summaryEnabled,
  summaryModel,
} from "@/server/summary/provider";
import { savedReport } from "@/features/summary/model";
import { can } from "@/features/membership/permissions";
export class SummaryError extends Error {}
function decode(content: string) {
  try {
    return savedReport.safeParse(JSON.parse(content)).data ?? null;
  } catch {
    return null;
  }
}
export function summaryPage(actor: string, boardId: string, id?: string) {
  return getDatabase().$transaction(
    async (tx) => {
      const role = await requireBoardPermission(
        tx,
        actor,
        boardId,
        "readSummaries",
      );
      const context = await summaryContext(tx, boardId);
      const history = await tx.aISummary.findMany({
        where: { boardId, dataHash: { not: null } },
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        take: 10,
        select: { id: true, createdAt: true },
      });
      const selected = id ?? history[0]?.id;
      const row = selected
        ? await tx.aISummary.findFirst({
            where: { id: selected, boardId, dataHash: { not: null } },
            select: {
              id: true,
              boardVersion: true,
              dataHash: true,
              createdAt: true,
              content: true,
            },
          })
        : null;
      const report = row && decode(row.content);
      return {
        board: context.board,
        today: context.today,
        facts: context.facts,
        enabled: summaryEnabled(),
        editable: can(role, "generateSummary"),
        history,
        summary:
          row && report
            ? {
                id: row.id,
                date: row.createdAt,
                report,
                stale:
                  row.dataHash !== context.hash ||
                  row.boardVersion !== context.board.version,
              }
            : null,
      };
    },
    { isolationLevel: "RepeatableRead" },
  );
}
// A short database lease serializes paid requests without holding a transaction
// across the network call. A crashed worker's lease expires automatically.
export async function generateSummary(
  actor: string,
  boardId: string,
  provider = interpret,
) {
  const db = getDatabase(),
    token = randomUUID();
  const claim = await db.$transaction(async (tx) => {
    await lockBoard(tx, boardId);
    await requireBoardPermission(tx, actor, boardId, "generateSummary");
    const ctx = await summaryContext(tx, boardId);
    const cached = await tx.aISummary.findUnique({
      where: { boardId_dataHash: { boardId, dataHash: ctx.hash } },
      select: { id: true, content: true, boardVersion: true },
    });
    if (cached && decode(cached.content)) {
      if (cached.boardVersion !== ctx.board.version)
        await tx.aISummary.update({
          where: { id: cached.id },
          data: { boardVersion: ctx.board.version },
        });
      return { cached: cached.id };
    }
    if (!summaryEnabled())
      throw new SummaryError(
        "AI is unavailable. The standard project overview is ready below.",
      );
    if (!ctx.facts.total)
      throw new SummaryError(
        "Add an active task before generating an AI summary.",
      );
    const now = new Date(),
      lease = await tx.summaryLease.findUnique({ where: { boardId } });
    if (lease && lease.expiresAt > now)
      throw new SummaryError(
        "A summary is already being generated. Try again shortly.",
      );
    if (
      !(await allowAttempt("summary-user", actor, 4, tx)) ||
      !(await allowAttempt("summary-board", boardId, 8, tx))
    )
      throw new SummaryError(
        "Generation limit reached. Try again in 15 minutes.",
      );
    const data = { token, expiresAt: new Date(+now + 60000) };
    await tx.summaryLease.upsert({
      where: { boardId },
      create: { boardId, ...data },
      update: data,
    });
    return { ctx };
  });
  if (claim.cached) return { id: claim.cached, cached: true };
  const ctx = claim.ctx!;
  try {
    const report = groundReport(await provider(ctx.payload), ctx);
    return await db.$transaction(async (tx) => {
      await lockBoard(tx, boardId);
      await requireBoardPermission(tx, actor, boardId, "generateSummary");
      const lease = await tx.summaryLease.findUnique({ where: { boardId } });
      const board = await tx.board.findUniqueOrThrow({
        where: { id: boardId },
        select: { version: true },
      });
      if (
        lease?.token !== token ||
        lease.expiresAt <= new Date() ||
        board.version !== ctx.board.version ||
        new Date().toISOString().slice(0, 10) !== ctx.today
      )
        throw new SummaryError(
          "The board changed during generation. Refresh and try again.",
        );
      const data = {
        boardVersion: board.version,
        model: summaryModel,
        content: JSON.stringify(report),
      };
      const row = await tx.aISummary.upsert({
        where: { boardId_dataHash: { boardId, dataHash: ctx.hash } },
        create: { boardId, dataHash: ctx.hash, ...data },
        update: { ...data, createdAt: new Date() },
        select: { id: true },
      });
      return { id: row.id, cached: false };
    });
  } finally {
    await db.summaryLease.deleteMany({ where: { boardId, token } });
  }
}
