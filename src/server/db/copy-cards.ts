import { recordActivity } from "@/server/services/activity";
import "server-only";
import { randomUUID } from "node:crypto";
import type { Prisma } from "@/generated/prisma/client";
export async function copyCards(
  tx: Prisma.TransactionClient,
  boardId: string,
  sourceId: string,
  listId: string,
  userId: string,
  single?: { id: string; position: bigint },
) {
  const cards = await tx.card.findMany({
    where: { boardId, listId: sourceId, id: single?.id },
    include: { labels: true, assignments: true, checklistItems: true },
  });
  for (const card of cards) {
    const id = randomUUID();
    const created = await tx.card.create({
      data: {
        id,
        boardId,
        listId,
        title: single
          ? Array.from(card.title).slice(0, 193).join("") + " (copy)"
          : card.title,
        description: card.description,
        priority: card.priority,
        position: single?.position ?? card.position,
        startsAt: card.startsAt,
        dueAt: card.dueAt,
        completedAt: card.completedAt,
        archivedAt: card.archivedAt,
        createdById: userId,
      },
    });
    if (single)
      await recordActivity(
        tx,
        boardId,
        userId,
        "CREATED",
        "CARD",
        id,
        `created ${created.title} by duplicating ${card.title}`,
      );
    if (card.labels.length)
      await tx.cardLabel.createMany({
        data: card.labels.map(({ labelId }) => ({
          boardId,
          cardId: id,
          labelId,
        })),
      });
    if (card.assignments.length)
      await tx.cardAssignment.createMany({
        data: card.assignments.map(({ userId }) => ({
          boardId,
          cardId: id,
          userId,
        })),
      });
    if (card.checklistItems.length)
      await tx.checklistItem.createMany({
        data: card.checklistItems.map(({ title, position, completedAt }) => ({
          cardId: id,
          title,
          position,
          completedAt,
        })),
      });
  }
}
