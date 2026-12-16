import { recordActivity } from "@/server/services/activity";
import { rolesFor } from "@/features/membership/permissions";
import "server-only";
import { z } from "zod";
import { getDatabase } from "@/server/db/client";
import { authorizeWrite, BoardWriteError } from "@/server/services/board-write";
import { copyCards } from "@/server/db/copy-cards";
const id = z.string().min(1).max(255);
const title = z.string().trim().min(1).max(200);
const date = z
  .union([z.literal(""), z.iso.date()])
  .transform((v) => (v ? new Date(v + "T00:00:00Z") : null));
const operation = z.discriminatedUnion("op", [
  z.object({ op: z.literal("create"), title }),
  z.object({
    op: z.literal("edit"),
    title,
    description: z.string().max(20000),
    priority: z.enum(["NONE", "LOW", "MEDIUM", "HIGH", "URGENT"]),
    startsAt: date,
    dueAt: date,
    completed: z.literal("on").optional(),
  }),
  z.object({
    op: z.enum(["assign", "unassign", "label", "unlabel", "check", "uncheck"]),
    target: id,
  }),
  z.object({
    op: z.literal("newLabel"),
    name: z.string().trim().min(1).max(60),
    color: z.string().regex(/^#[0-9a-f]{6}$/i),
  }),
  z.object({ op: z.literal("item"), title }),
  z.object({
    op: z.literal("comment"),
    body: z.string().trim().min(1).max(10000),
  }),
  z.object({ op: z.literal("delete"), confirm: z.literal("yes") }),
  z.object({ op: z.enum(["archive", "restore", "duplicate"]) }),
]);
export const scope = z.object({
  boardId: id,
  listId: id,
  cardId: id.optional(),
});
export async function mutateCard(actor: string, input: unknown) {
  const { boardId, listId, cardId } = scope.parse(input);
  const data = operation.parse(input);
  return getDatabase().$transaction(async (tx) => {
    await authorizeWrite(tx, boardId, actor, "cards");
    const list = await tx.list.findFirst({
      where: { id: listId, boardId, archivedAt: null },
      select: { id: true, title: true, completesCards: true },
    });
    if (!list) throw new BoardWriteError("List unavailable.");
    const nextPosition = async () =>
      ((
        await tx.card.aggregate({
          where: { boardId, listId },
          _max: { position: true },
        })
      )._max.position ?? 0n) +
      (1n << 32n);
    if (data.op === "create") {
      const created = await tx.card.create({
        data: {
          boardId,
          listId,
          title: data.title,
          priority: "NONE",
          createdById: actor,
          position: await nextPosition(),
        },
      });
      await recordActivity(
        tx,
        boardId,
        actor,
        "CREATED",
        "CARD",
        created.id,
        `created ${created.title} in ${list.title}`,
      );
      return;
    }
    if (!cardId) throw new BoardWriteError("Card unavailable.");
    const card = await tx.card.findFirst({
      where: { id: cardId, boardId, listId },
      select: {
        id: true,
        title: true,
        dueAt: true,
        archivedAt: true,
        completedAt: true,
      },
    });
    if (
      !card ||
      Boolean(card.archivedAt) !==
        (data.op === "restore" || data.op === "delete")
    )
      throw new BoardWriteError("Card unavailable for this change.");
    const where = { id: cardId, boardId, listId };
    switch (data.op) {
      case "edit":
        if (data.startsAt && data.dueAt && data.startsAt > data.dueAt)
          throw new BoardWriteError(
            "Due date must be on or after the start date.",
          );
        await tx.card.update({
          where,
          data: {
            title: data.title,
            description: data.description,
            priority: data.priority,
            startsAt: data.startsAt,
            dueAt: data.dueAt,
            completedAt: data.completed
              ? (card.completedAt ?? new Date())
              : null,
          },
        });
        if (card.dueAt?.getTime() !== data.dueAt?.getTime())
          await recordActivity(
            tx,
            boardId,
            actor,
            "UPDATED",
            "CARD",
            cardId,
            data.dueAt
              ? `set the deadline for ${data.title} to ${data.dueAt.toISOString().slice(0, 10)}`
              : `cleared the deadline for ${data.title}`,
            {
              previousDueDate: card.dueAt?.toISOString().slice(0, 10) ?? null,
              dueDate: data.dueAt?.toISOString().slice(0, 10) ?? null,
            },
          );
        if (Boolean(card.completedAt) !== Boolean(data.completed))
          await recordActivity(
            tx,
            boardId,
            actor,
            "UPDATED",
            "CARD",
            cardId,
            data.completed
              ? `marked ${data.title} complete`
              : `cleared the completion mark on ${data.title}`,
            data.completed ? { event: "card.completed" } : {},
          );
        return;
      case "archive":
      case "restore":
        await tx.card.update({
          where,
          data: { archivedAt: data.op === "archive" ? new Date() : null },
        });
        await recordActivity(
          tx,
          boardId,
          actor,
          data.op === "archive" ? "ARCHIVED" : "RESTORED",
          "CARD",
          cardId,
          `${data.op === "archive" ? "archived" : "restored"} ${card.title}`,
        );
        return;
      case "delete":
        await tx.card.delete({ where });
        return;
      case "duplicate":
        await copyCards(tx, boardId, listId, listId, actor, {
          id: cardId,
          position: await nextPosition(),
        });
        return;
      case "assign":
      case "unassign": {
        const userId = data.target;
        const member = await tx.boardMember.findUnique({
          where: { boardId_userId: { boardId, userId } },
          select: { user: { select: { name: true } } },
        });
        if (!member)
          throw new BoardWriteError("Choose a member of this board.");
        const changed =
          data.op === "assign"
            ? await tx.cardAssignment.createMany({
                data: { boardId, cardId, userId },
                skipDuplicates: true,
              })
            : await tx.cardAssignment.deleteMany({
                where: { boardId, cardId, userId },
              });
        if (changed.count)
          await recordActivity(
            tx,
            boardId,
            actor,
            "UPDATED",
            "CARD",
            cardId,
            data.op === "assign"
              ? `assigned ${member.user.name || "a member"} to ${card.title}`
              : `unassigned ${member.user.name || "a member"} from ${card.title}`,
          );
        break;
      }
      case "label":
      case "unlabel":
      case "newLabel": {
        const labelId =
          data.op === "newLabel"
            ? (
                await tx.label.upsert({
                  where: { boardId_name: { boardId, name: data.name } },
                  create: { boardId, name: data.name, color: data.color },
                  update: {},
                })
              ).id
            : data.target;
        if (!(await tx.label.count({ where: { boardId, id: labelId } })))
          throw new BoardWriteError("Choose a label from this board.");
        if (data.op === "unlabel")
          await tx.cardLabel.deleteMany({
            where: { boardId, cardId, labelId },
          });
        else
          await tx.cardLabel.createMany({
            data: { boardId, cardId, labelId },
            skipDuplicates: true,
          });
        break;
      }
      case "item": {
        const last = await tx.checklistItem.aggregate({
          where: { cardId },
          _max: { position: true },
        });
        await tx.checklistItem.create({
          data: {
            cardId,
            title: data.title,
            position: (last._max.position ?? 0n) + 1n,
          },
        });
        break;
      }
      case "check":
      case "uncheck": {
        const result = await tx.checklistItem.updateMany({
          where: { id: data.target, cardId },
          data: { completedAt: data.op === "check" ? new Date() : null },
        });
        if (!result.count)
          throw new BoardWriteError("Checklist item unavailable.");
        break;
      }
      case "comment": {
        const comment = await tx.comment.create({
          data: { cardId, authorId: actor, body: data.body },
        });
        await recordActivity(
          tx,
          boardId,
          actor,
          "CREATED",
          "COMMENT",
          comment.id,
          `commented on ${card.title}`,
        );
        break;
      }
    }
    await tx.card.update({ where, data: { updatedAt: new Date() } });
  });
}
const person = { id: true, name: true, email: true } as const;
export function readCard(
  actor: string,
  boardId: string,
  listId: string,
  cardId: string,
) {
  return getDatabase().card.findFirst({
    where: {
      id: cardId,
      boardId,
      listId,
      list: {
        board: {
          members: { some: { userId: actor, role: { in: rolesFor.view } } },
        },
      },
    },
    include: {
      createdBy: { select: person },
      list: {
        select: {
          completesCards: true,
          archivedAt: true,
          board: {
            select: {
              labels: { orderBy: { name: "asc" } },
              members: { select: { user: { select: person } } },
            },
          },
        },
      },
      assignments: { select: { userId: true } },
      labels: { select: { labelId: true } },
      checklistItems: { orderBy: { position: "asc" } },
      comments: {
        orderBy: [{ createdAt: "asc" }, { id: "asc" }],
        include: { author: { select: person } },
      },
    },
  });
}
