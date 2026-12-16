import { recordActivity } from "@/server/services/activity";
import { rolesFor } from "@/features/membership/permissions";
import {
  activeTemplateStages,
  templates,
  type BoardTemplate,
} from "@/features/boards/templates";
import "server-only";

import { getDatabase } from "@/server/db/client";

export function insertBoard(input: {
  title: string;
  description?: string;
  background?: string;
  ownerId: string;
  template?: BoardTemplate;
}) {
  const { ownerId, template = "Empty Board", ...board } = input;

  return getDatabase().$transaction(async (tx) => {
    const created = await tx.board.create({
      data: {
        ...board,
        lists: {
          create: templates[template].map((title, i, lists) => ({
            title,
            position: BigInt(i + 1) << 32n,
            tracksProgress: activeTemplateStages.has(title),
            completesCards: i === lists.length - 1,
          })),
        },
        members: { create: { userId: ownerId, role: "OWNER" } },
      },
    });
    await recordActivity(
      tx,
      created.id,
      ownerId,
      "CREATED",
      "BOARD",
      created.id,
      `created ${created.title}`,
    );
    return created;
  });
}

export function findActiveBoardMembership(boardId: string, userId: string) {
  return getDatabase().boardMember.findUnique({
    where: {
      boardId_userId: { boardId, userId },
      board: { archivedAt: null },
      role: { in: rolesFor.view },
    },
    select: {
      role: true,
      board: {
        select: {
          id: true,
          title: true,
          description: true,
          background: true,
          version: true,
          createdAt: true,
          updatedAt: true,
          lists: {
            where: { archivedAt: null },
            orderBy: { position: "asc" },
            select: {
              id: true,
              title: true,
              position: true,
              completesCards: true,
              cards: {
                where: { archivedAt: null },
                orderBy: { position: "asc" },
                select: {
                  id: true,
                  title: true,
                  description: true,
                  position: true,
                  priority: true,
                  startsAt: true,
                  dueAt: true,
                  completedAt: true,
                  createdById: true,
                  createdAt: true,
                  updatedAt: true,
                },
              },
            },
          },
        },
      },
    },
  });
}
