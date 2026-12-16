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
test("Board boundaries, rollback and competing position updates", async (t) => {
  const db = getDatabase();
  const ids = [],
    users = [];
  await assertTestDatabase(db);
  t.after(async () => {
    try {
      await db.board.deleteMany({ where: { id: { in: ids } } });
      await db.user.deleteMany({ where: { id: { in: users } } });
    } finally {
      await db.$disconnect();
    }
  });
  for (const name of [
    "Movement test editor",
    "Movement test viewer",
    "Movement test owner",
  ]) {
    const u = await db.user.create({ data: { name } });
    users.push(u.id);
  }
  const [editor, viewer, owner] = users;
  for (const title of ["Movement test", "Adjacent board"]) {
    const b = await db.board.create({
      data: {
        title,
        members: {
          create: [
            { userId: owner, role: "OWNER" },
            { userId: editor, role: "MEMBER" },
            { userId: viewer, role: "VIEWER" },
          ],
        },
      },
    });
    ids.push(b.id);
  }
  const [boardId, otherBoard] = ids;
  const createList = (boardId, title, position) =>
    db.list.create({ data: { boardId, title, position } });
  const a = await createList(boardId, "Alpha", 1n),
    b = await createList(boardId, "Beta", 2n),
    outside = await createList(otherBoard, "Foreign", 1n);
  const createCard = (list, title, position) =>
    db.card.create({
      data: { boardId: list.boardId, listId: list.id, title, position },
    });
  const first = await createCard(a, "First", 1n),
    second = await createCard(b, "Second", 1n);
  const move = {
    kind: "card",
    id: first.id,
    from: a.id,
    to: b.id,
    beforeId: second.id,
  };
  const save = (actor, m, version = 0) =>
    persistMove(actor, { boardId, version, move: m });
  await assert.rejects(save(viewer, move), /unavailable/);
  for (const override of [
    { from: b.id },
    { to: outside.id },
    { to: "missing" },
    { beforeId: first.id },
  ]) {
    await assert.rejects(save(editor, { ...move, ...override }), /unavailable/);
  }
  const snapshot = () =>
    db.board.findUniqueOrThrow({
      where: { id: boardId },
      select: { version: true },
    });
  assert.equal((await snapshot()).version, 0);
  const raced = await Promise.allSettled([
    save(editor, move),
    save(editor, move),
  ]);
  assert.equal(raced.filter((r) => r.status === "fulfilled").length, 1);
  assert.match(
    raced.find((r) => r.status === "rejected").reason.message,
    /board changed/,
  );
  assert.equal((await snapshot()).version, 1);
  const cards = await db.card.findMany({
    where: { boardId },
    orderBy: { position: "asc" },
  });
  assert.deepEqual(
    cards.map((c) => c.id),
    [first.id, second.id],
  );
  assert.ok(cards.every((c) => c.listId === b.id));
  assert.ok(cards[1].position > cards[0].position);
});
