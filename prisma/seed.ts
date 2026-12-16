import "dotenv/config";

import { createDatabaseClient } from "../src/server/db/create-client.ts";
import { activeTemplateStages } from "../src/features/boards/templates.ts";
import { sampleLists } from "./seed-data.ts";

const boardId = "flowboard-product-launch";
const title = "FlowBoard Product Launch";
const ownerId = "flowboard-demo-owner";
const positionStep = 1n << 32n;
const millisecondsPerDay = 86_400_000;
const today = new Date();
today.setUTCHours(0, 0, 0, 0);

function dateAtOffset(days: number | undefined) {
  return days === undefined
    ? null
    : new Date(today.getTime() + days * millisecondsPerDay);
}

const db = createDatabaseClient();

try {
  const created = await db.$transaction(async (tx) => {
    const claim = await tx.board.createMany({
      data: [
        {
          id: boardId,
          title,
          description:
            "Engineering and release work for the FlowBoard product launch.",
          background: "indigo",
        },
      ],
      skipDuplicates: true,
    });

    // The first transaction to insert this ID creates the entire fixture.
    if (claim.count === 0) return false;

    await tx.user.upsert({
      where: { id: ownerId },
      update: {},
      create: {
        id: ownerId,
        email: "owner@flowboard.example",
        name: "Alex Morgan",
      },
    });

    await tx.boardMember.create({
      data: { boardId, userId: ownerId, role: "OWNER" },
    });

    for (const [listIndex, list] of sampleLists.entries()) {
      const { id: listId } = await tx.list.create({
        data: {
          boardId,
          title: list.title,
          tracksProgress: activeTemplateStages.has(list.title),
          completesCards: list.completesCards ?? false,
          position: positionStep * BigInt(listIndex + 1),
        },
        select: { id: true },
      });

      await tx.card.createMany({
        data: list.cards.map((card, cardIndex) => ({
          boardId,
          listId,
          title: card.title,
          description: card.description,
          position: positionStep * BigInt(cardIndex + 1),
          priority: card.priority,
          startsAt: dateAtOffset(card.startedInDays),
          dueAt: dateAtOffset(card.dueInDays),
          completedAt: dateAtOffset(card.completedInDays),
          createdById: ownerId,
        })),
      });
    }

    return true;
  });

  console.log(
    created ? `Seeded ${title}.` : `${title} already exists. Skipped seeding.`,
  );
} finally {
  await db.$disconnect();
}
