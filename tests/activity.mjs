import { assertTestDatabase } from "./support/database.mjs";
import { URL } from "node:url";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import test from "node:test";

const src = new URL("../src/", import.meta.url);
registerHooks({
  resolve(spec, context, next) {
    return next(
      spec.startsWith("@/") ? new URL(spec.slice(2) + ".ts", src).href : spec,
      context,
    );
  },
});
const { getDatabase } = await import("../src/server/db/client.ts");
const { persistMove } = await import("../src/server/services/movement.ts");
const { createBoard } = await import("../src/server/services/boards.ts");
const { mutateCard } = await import("../src/server/services/cards.ts");
const { activityPage } = await import("../src/server/services/activity.ts");
test("Committed changes produce safe, member-only, paginated activity", async (t) => {
  const db = getDatabase(),
    users = [],
    boards = [];
  await assertTestDatabase(db);
  t.after(async () => {
    try {
      await db.board.deleteMany({ where: { id: { in: boards } } });
      await db.user.deleteMany({ where: { id: { in: users } } });
    } finally {
      await db.$disconnect();
    }
  });
  for (const name of ["Avery", "Robin", "Sky"]) {
    users.push((await db.user.create({ data: { name } })).id);
  }
  const [owner, viewer, outsider] = users;
  const { id: boardId } = await createBoard(owner, {
    title: "Activity checks",
    template: "Software Development",
  });
  boards.push(boardId);
  const lists = await db.list.findMany({
    where: { boardId },
    orderBy: { position: "asc" },
  });
  const listId = lists[0].id,
    to = lists.at(-1).id;
  await db.boardMember.create({
    data: { boardId, userId: viewer, role: "VIEWER" },
  });
  const cardTitle = "Release notes";
  await mutateCard(owner, { boardId, listId, op: "create", title: cardTitle });
  const { id: cardId } = await db.card.findFirstOrThrow({
    where: { boardId, title: cardTitle },
  });
  const change = (data, actor = owner) =>
    mutateCard(actor, { boardId, listId, cardId, ...data });
  const count = () => db.activityLog.count({ where: { boardId } });
  await assert.rejects(change({ op: "archive" }, viewer));
  assert.equal(await count(), 2);
  const fields = {
    op: "edit",
    title: cardTitle,
    description: "Private detail",
    startsAt: "",
    dueAt: "2030-06-01",
    priority: "MEDIUM",
    completed: "on",
  };
  await change(fields);
  await change(fields);
  assert.equal(await count(), 4);
  const version = (await db.board.findUniqueOrThrow({ where: { id: boardId } }))
    .version;
  await persistMove(owner, {
    boardId,
    version,
    move: { kind: "card", id: cardId, from: listId, to, beforeId: null },
  });
  await change({ listId: to, op: "archive" });
  await change({ listId: to, op: "restore" });
  for (let i = 0; i < 28; i++)
    await change({
      listId: to,
      op: "comment",
      body: "private comment body",
      actorId: outsider,
      metadata: { description: "fabricated event" },
    });
  const first = await activityPage(viewer, boardId);
  assert.equal(first.items.length, 25);
  assert.ok(first.next);
  await change({
    listId: to,
    op: "comment",
    body: "after first page",
  });
  const second = await activityPage(viewer, boardId, first.next);
  const combined = [...first.items, ...second.items];
  assert.equal(second.next, null);
  assert.equal(combined.length, (await count()) - 1);
  assert.equal(new Set(combined.map((i) => i.id)).size, combined.length);
  assert.ok(combined.every((i) => i.actor.id === owner));
  const text = combined.map((i) => i.description).join("\n");
  for (const expected of [
    "created Activity checks",
    "created Release notes in Backlog",
    "set the deadline",
    "marked Release notes complete",
    "moved Release notes from Backlog to Done",
    "archived Release notes",
    "commented on Release notes",
  ])
    assert.ok(text.includes(expected), expected);
  assert.doesNotMatch(
    text,
    /private comment body|Private detail|fabricated event/,
  );
  await assert.rejects(activityPage(outsider, boardId));
  await db.boardMember.delete({
    where: { boardId_userId: { boardId, userId: viewer } },
  });
  await assert.rejects(activityPage(viewer, boardId, first.next));
});
