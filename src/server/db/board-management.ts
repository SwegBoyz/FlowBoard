import { recordActivity } from "@/server/services/activity";
import "server-only";
import {
  lockBoard,
  requireBoardPermission,
  PermissionError,
} from "@/server/services/permission";
import { rolesFor } from "@/features/membership/permissions";
import type { Prisma } from "@/generated/prisma/client";
import { randomUUID } from "node:crypto";
import { getDatabase } from "@/server/db/client";

export function dashboardBoards(userId: string) {
  return getDatabase().boardMember.findMany({
    where: { userId, role: { in: rolesFor.view } },
    select: {
      role: true,
      preference: { select: { isStarred: true, lastViewedAt: true } },
      board: {
        select: {
          id: true,
          title: true,
          description: true,
          archivedAt: true,
          updatedAt: true,
        },
      },
    },
    orderBy: { board: { updatedAt: "desc" } },
  });
}
export function boardDetail(id: string, userId: string) {
  return getDatabase().$transaction(
    async (tx) => {
      const result = await tx.boardMember.findUnique({
        where: {
          boardId_userId: { boardId: id, userId },
          role: { in: rolesFor.view },
        },
        select: {
          role: true,
          preference: { select: { isStarred: true } },
          board: {
            select: {
              id: true,
              title: true,
              description: true,
              version: true,
              archivedAt: true,
              lists: {
                orderBy: { position: "asc" },
                select: {
                  id: true,
                  title: true,
                  archivedAt: true,
                  isCollapsed: true,
                  tracksProgress: true,
                  completesCards: true,
                  cards: {
                    orderBy: { position: "asc" },
                    select: {
                      id: true,
                      title: true,
                      description: true,
                      priority: true,
                      dueAt: true,
                      completedAt: true,
                      archivedAt: true,
                      assignments: {
                        select: {
                          member: {
                            select: {
                              user: {
                                select: { id: true, name: true, email: true },
                              },
                            },
                          },
                        },
                      },
                      labels: {
                        select: {
                          label: {
                            select: { id: true, name: true, color: true },
                          },
                        },
                      },
                      _count: { select: { comments: true } },
                    },
                  },
                },
              },
            },
          },
        },
      });
      if (!result) return null;
      const counts = await tx.checklistItem.groupBy({
        by: ["cardId"],
        where: { card: { boardId: id } },
        _count: { _all: true, completedAt: true },
      });
      const byCard = new Map(counts.map((row) => [row.cardId, row._count]));
      return {
        ...result,
        board: {
          ...result.board,
          lists: result.board.lists.map((list) => ({
            ...list,
            cards: list.cards.map((card) => {
              const count = byCard.get(card.id);
              return {
                ...card,
                checklistTotal: count?._all ?? 0,
                checklistDone: count?.completedAt ?? 0,
              };
            }),
          })),
        },
      };
    },
    { isolationLevel: "RepeatableRead" },
  );
}
export function setPreference(
  boardId: string,
  userId: string,
  data: { isStarred: boolean } | { lastViewedAt: Date },
) {
  return getDatabase().boardMember.update({
    where: {
      boardId_userId: { boardId, userId },
      role: { in: rolesFor.preferences },
    },
    data: { preference: { upsert: { create: data, update: data } } },
    select: { boardId: true },
  });
}
export async function manageBoard(
  id: string,
  userId: string,
  operation: "archive" | "restore" | "delete" | "edit",
  details?: { title: string; description: string },
) {
  return getDatabase()
    .$transaction(async (db) => {
      await lockBoard(db, id);
      await requireBoardPermission(db, userId, id, "settings");
      if (operation === "delete")
        return (
          await db.board.deleteMany({
            where: { id, archivedAt: { not: null } },
          })
        ).count;
      return (
        await db.board.updateMany({
          where: {
            id,
            archivedAt: operation === "restore" ? { not: null } : null,
          },
          data: {
            ...(operation === "edit"
              ? details
              : { archivedAt: operation === "archive" ? new Date() : null }),
            version: { increment: 1 },
          },
        })
      ).count;
    })
    .catch((error) => {
      if (error instanceof PermissionError) return 0;
      throw error;
    });
}
export function duplicateBoard(id: string, userId: string) {
  return getDatabase().$transaction(
    async (tx) => {
      try {
        await lockBoard(tx, id);
        await requireBoardPermission(tx, userId, id, "settings");
      } catch (error) {
        if (error instanceof PermissionError) return null;
        throw error;
      }
      const source = await tx.board.findFirst({
        where: {
          id,
          archivedAt: null,
        },
        include: {
          labels: true,
          lists: {
            include: {
              cards: { include: { labels: true, checklistItems: true } },
            },
          },
        },
      });
      if (!source) return null;
      const board = await tx.board.create({
        data: {
          title: source.title.slice(0, 153) + " (copy)",
          description: source.description,
          background: source.background,
          members: { create: { userId, role: "OWNER" } },
        },
        select: { id: true },
      });
      const labels = new Map(
        source.labels.map((label) => [label.id, randomUUID()]),
      );
      const lists: Prisma.ListCreateManyInput[] = [];
      const cards: Prisma.CardCreateManyInput[] = [];
      const links: Prisma.CardLabelCreateManyInput[] = [];
      const checklist: Prisma.ChecklistItemCreateManyInput[] = [];
      const boardId = board.id;
      for (const list of source.lists) {
        const listId = randomUUID();
        lists.push({
          id: listId,
          boardId,
          title: list.title,
          position: list.position,
          archivedAt: list.archivedAt,
          tracksProgress: list.tracksProgress,
          completesCards: list.completesCards,
          isCollapsed: list.isCollapsed,
        });
        for (const card of list.cards) {
          const cardId = randomUUID();
          cards.push({
            id: cardId,
            boardId,
            listId,
            title: card.title,
            description: card.description,
            priority: card.priority,
            position: card.position,
            startsAt: card.startsAt,
            dueAt: card.dueAt,
            archivedAt: card.archivedAt,
            completedAt: card.completedAt,
            createdById: userId,
          });
          for (const link of card.labels)
            links.push({ boardId, cardId, labelId: labels.get(link.labelId)! });
          for (const entry of card.checklistItems)
            checklist.push({
              cardId,
              title: entry.title,
              position: entry.position,
              completedAt: entry.completedAt,
            });
        }
      }
      await tx.label.createMany({
        data: source.labels.map((label) => ({
          id: labels.get(label.id),
          boardId,
          name: label.name,
          color: label.color,
        })),
      });
      await tx.list.createMany({ data: lists });
      await tx.card.createMany({ data: cards });
      await tx.cardLabel.createMany({ data: links });
      await tx.checklistItem.createMany({ data: checklist });
      await recordActivity(
        tx,
        boardId,
        userId,
        "CREATED",
        "BOARD",
        boardId,
        `created a copy of ${source.title}`,
      );
      return board;
    },
    { isolationLevel: "Serializable", timeout: 30000 },
  );
}
