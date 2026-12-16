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
const { projectAnalytics } =
  await import("../src/server/services/analytics.ts");
const { mutateCard } = await import("../src/server/services/cards.ts");
const { mutateList } = await import("../src/server/services/lists.ts");
test("Board analytics reconcile to individual stored cards, assignments and events", async (t) => {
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
  for (const name of ["Editor", "Reviewer", "Observer", "Outsider"]) {
    users.push((await db.user.create({ data: { name } })).id);
  }
  const [owner, member, viewer, outsider] = users;
  async function board(title) {
    const row = await db.board.create({
      data: {
        title,
        members: {
          create: [
            { userId: owner, role: "OWNER" },
            { userId: member, role: "MEMBER" },
            { userId: viewer, role: "VIEWER" },
          ],
        },
      },
    });
    boards.push(row.id);
    return row.id;
  }
  const id = await board("Verification board"),
    other = await board("Other board");
  const asOf = new Date("2031-06-15T14:00:00Z"),
    today = new Date("2031-06-15T00:00:00Z");
  const report = (actor = viewer) => projectAnalytics(actor, id, asOf);
  assert.deepEqual((await report()).totals, {
    total: 0,
    completed: 0,
    pending: 0,
    inProgress: 0,
    overdue: 0,
    percentage: 0,
  });
  assert.deepEqual((await report()).history, []);
  async function lane(boardId, title, position, extra = {}) {
    return db.list.create({
      data: { boardId, title, position: BigInt(position), ...extra },
    });
  }
  const backlog = await lane(id, "Queue", 1),
    wip = await lane(id, "Implementing", 2),
    done = await lane(id, "Shipped", 3, { completesCards: true }),
    closed = await lane(id, "Old lane", 4, { archivedAt: asOf }),
    foreign = await lane(other, "Outside", 1);
  await lane(id, "Empty lane", 5);
  await assert.rejects(
    mutateList(viewer, id, wip.id, "progress"),
    /unavailable/,
  );
  await mutateList(member, id, wip.id, "progress");
  await mutateList(member, id, wip.id, "rename", "Renamed lane");
  let pos = 0;
  const card = (list, title, extra = {}) =>
    db.card.create({
      data: {
        boardId: list.boardId,
        listId: list.id,
        title,
        position: BigInt(++pos),
        ...extra,
      },
    });
  const overdue = await card(wip, "Behind", {
    priority: "URGENT",
    dueAt: new Date(+today - 1),
  });
  const due = await card(backlog, "Due today", {
    priority: "NONE",
    dueAt: today,
  });
  const finished = await card(wip, "Marked complete", {
    priority: "HIGH",
    dueAt: today,
  });
  const edit = {
    boardId: id,
    listId: wip.id,
    cardId: finished.id,
    op: "edit",
    title: finished.title,
    priority: "HIGH",
    startsAt: "",
    dueAt: "2031-06-15",
    description: "",
    completed: "on",
  };
  await mutateCard(member, edit);
  const completion = await db.activityLog.findFirstOrThrow({
    where: {
      boardId: id,
      entityId: finished.id,
      metadata: { path: ["event"], equals: "card.completed" },
    },
  });
  await db.activityLog.update({
    where: { id: completion.id },
    data: { createdAt: new Date(+today - 86400000 * 2) },
  });
  const stored = await db.activityLog.findUniqueOrThrow({
    where: { id: completion.id },
    select: { createdAt: true },
  });
  assert.equal(stored.createdAt.toISOString(), "2031-06-13T00:00:00.000Z");
  assert.deepEqual((await report()).history, [
    { date: "2031-06-13", count: 1 },
  ]);
  const implicit = await card(done, "Done by list", {
    priority: "LOW",
    dueAt: new Date(+today - 86400000),
  });
  await card(done, "Both completion mechanisms", { completedAt: asOf });
  const hidden = await card(closed, "Archived lane", { dueAt: today });
  await card(wip, "Archived card", { archivedAt: asOf, dueAt: today });
  await card(foreign, "Other board task", { dueAt: today });
  await card(backlog, "No deadline");
  await card(backlog, "Outside deadline window", {
    dueAt: new Date(+today + 14 * 86400000),
  });
  for (let i = 1; i <= 10; i++)
    await card(wip, "Deadline " + i, {
      dueAt: new Date(+today + i * 86400000),
    });
  for (const [c, userId] of [
    [overdue, owner],
    [overdue, member],
    [due, member],
    [finished, member],
    [implicit, owner],
    [hidden, owner],
  ])
    await db.cardAssignment.create({
      data: { boardId: id, cardId: c.id, userId },
    });
  for (const [boardId, time, metadata] of [
    [id, today, { event: "card.completed" }],
    [id, today, { event: "card.completed" }],
    [id, today, { description: "ordinary edit" }],
    [id, new Date(+today - 30 * 86400000), { event: "card.completed" }],
    [other, today, { event: "card.completed" }],
  ]) {
    await db.activityLog.create({
      data: {
        boardId,
        actorId: owner,
        entityType: "CARD",
        action: "UPDATED",
        entityId: "historical-card",
        metadata,
        createdAt: time,
      },
    });
  }
  const result = await report();
  const all = await db.card.findMany({
    where: { boardId: id },
    include: { list: true, assignments: true },
    orderBy: [{ dueAt: "asc" }, { id: "asc" }],
  });
  const visible = all.filter((c) => !c.archivedAt && !c.list.archivedAt);
  const complete = visible.filter(
      (c) => c.completedAt || c.list.completesCards,
    ),
    open = visible.filter((c) => !complete.includes(c));
  const inProgress = open.filter((c) => c.list.tracksProgress).length;
  assert.deepEqual(result.totals, {
    total: visible.length,
    completed: complete.length,
    pending: open.length - inProgress,
    inProgress,
    overdue: open.filter((c) => c.dueAt && c.dueAt < today).length,
    percentage: Math.round((complete.length / visible.length) * 1000) / 10,
  });
  assert.deepEqual(
    result.lists.map((l) => [l.title, l.count]),
    [backlog.title, "Renamed lane", done.title, "Empty lane"].map((title) => [
      title,
      visible.filter((c) => c.list.title === title).length,
    ]),
  );
  assert.deepEqual(
    result.priorities.map((p) => [p.priority, p.count]),
    ["URGENT", "HIGH", "MEDIUM", "LOW", "NONE"].map((p) => [
      p,
      visible.filter((c) => c.priority === p).length,
    ]),
  );
  assert.deepEqual(
    result.workload.map((m) => [m.name, m.count]),
    [
      ["Reviewer", member],
      ["Editor", owner],
      ["Observer", viewer],
    ].map(([name, id]) => [
      name,
      open.filter((c) => c.assignments.some((a) => a.userId === id)).length,
    ]),
  );
  assert.deepEqual(
    result.deadlines.map((c) => [c.id, c.title, c.date]),
    open
      .filter(
        (c) =>
          c.dueAt &&
          c.dueAt >= today &&
          c.dueAt < new Date(+today + 14 * 86400000),
      )
      .slice(0, 8)
      .map((c) => [c.id, c.title, c.dueAt.toISOString().slice(0, 10)]),
  );
  assert.deepEqual(result.history, [
    { date: "2031-06-13", count: 1 },
    { date: "2031-06-14", count: 0 },
    { date: "2031-06-15", count: 2 },
  ]);
  for (const actor of [owner, member])
    assert.deepEqual(await report(actor), result);
  await assert.rejects(report(outsider));
  await db.boardMember.delete({
    where: { boardId_userId: { boardId: id, userId: viewer } },
  });
  await assert.rejects(report());
});
