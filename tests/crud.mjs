import test from "node:test";
import assert from "node:assert/strict";
import { URL } from "node:url";
import { registerHooks } from "node:module";
import { assertTestDatabase } from "./support/database.mjs";
const src = new URL("../src/", import.meta.url);
registerHooks({
  resolve(spec, ctx, next) {
    return next(
      spec.startsWith("@/") ? new URL(spec.slice(2) + ".ts", src).href : spec,
      ctx,
    );
  },
});
const { getDatabase } = await import("../src/server/db/client.ts");
const { createBoard } = await import("../src/server/services/boards.ts");
const { mutateList } = await import("../src/server/services/lists.ts");
const { mutateCard, readCard } =
  await import("../src/server/services/cards.ts");
test("board creation grants ownership and persists list/card lifecycle", async (t) => {
  const db = getDatabase();
  await assertTestDatabase(db);
  t.after(() => db.$disconnect());
  const user = await db.user.create({ data: { name: "Lifecycle owner" } });
  const board = await createBoard(user.id, { title: "Lifecycle" });
  assert.equal(
    (
      await db.boardMember.findUniqueOrThrow({
        where: { boardId_userId: { boardId: board.id, userId: user.id } },
      })
    ).role,
    "OWNER",
  );
  const listOp = (id, op, title) =>
    mutateList(user.id, board.id, id, op, title);
  await listOp("", "create", "Drafts");
  const list = await db.list.findFirstOrThrow({
    where: { boardId: board.id, title: "Drafts" },
  });
  await listOp(list.id, "rename", "Review");
  assert.equal(
    (await db.list.findUniqueOrThrow({ where: { id: list.id } })).title,
    "Review",
  );
  const write = (input) =>
    mutateCard(user.id, { boardId: board.id, listId: list.id, ...input });
  await write({ op: "create", title: "Release" });
  const card = await db.card.findFirstOrThrow({
    where: { listId: list.id, title: "Release" },
  });
  const update = (op, data = {}) => write({ op, cardId: card.id, ...data });
  await update("edit", {
    title: "Release candidate",
    description: "Ready",
    priority: "HIGH",
    startsAt: "",
    dueAt: "",
    completed: "on",
  });
  await update("comment", { body: "Reviewed" });
  const saved = await readCard(user.id, board.id, list.id, card.id);
  assert.equal(saved.title, "Release candidate");
  assert.ok(saved.completedAt);
  assert.equal(saved.comments[0].authorId, user.id);
  await update("archive");
  await update("restore");
  await update("archive");
  await update("delete", { confirm: "yes" });
  assert.equal(await db.comment.count({ where: { cardId: card.id } }), 0);
  assert.equal(await readCard(user.id, board.id, list.id, card.id), null);
  await listOp(list.id, "archive");
  await listOp(list.id, "restore");
  await listOp(list.id, "archive");
  await listOp(list.id, "delete");
  assert.equal(await db.list.count({ where: { boardId: board.id } }), 0);
});
