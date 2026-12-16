import { assertTestDatabase } from "./support/database.mjs";
// Run against a local FlowBoard test server connected to the same migrated DATABASE_URL.
import assert from "node:assert/strict";
import { randomBytes, createHash } from "node:crypto";
import { registerHooks } from "node:module";
import { URL, URLSearchParams } from "node:url";
import process from "node:process";
import test from "node:test";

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
const { hashPassword } = await import("../src/server/db/credentials.ts");
const { fetch, FormData } = globalThis;
const origin = new URL(
  process.env.FLOWBOARD_TEST_URL ?? "http://127.0.0.1:3000",
).origin;
assert.ok(
  ["localhost", "127.0.0.1", "[::1]"].includes(new URL(origin).hostname),
);
test("Board access through authenticated production endpoints", async (t) => {
  const db = getDatabase(),
    users = [],
    boards = [];
  const password = randomBytes(24).toString("hex"),
    passwordHash = await hashPassword(password);
  await assertTestDatabase(db);
  t.after(async () => {
    try {
      await db.board.deleteMany({ where: { id: { in: boards } } });
      await db.user.deleteMany({ where: { id: { in: users } } });
    } finally {
      await db.$disconnect();
    }
  });
  async function account(existing) {
    const user =
      existing ??
      (await db.user.create({
        data: {
          email: randomBytes(10).toString("hex") + "@example.test",
          passwordHash,
        },
      }));
    const { email } = user;
    if (!existing) users.push(user.id);
    const jar = new Map();
    async function request(path, opts = {}) {
      const res = await fetch(origin + path, {
        redirect: "manual",
        ...opts,
        headers: {
          origin,
          cookie: [...jar.values()].join("; "),
          ...opts.headers,
        },
      });
      for (const c of res.headers.getSetCookie()) {
        const pair = c.split(";")[0];
        jar.set(pair.split("=")[0], pair);
      }
      return res;
    }
    const { csrfToken } = await (await request("/api/auth/csrf")).json();
    await request("/api/auth/callback/credentials", {
      method: "POST",
      body: new URLSearchParams({ csrfToken, email, password }),
    });
    assert.equal(
      (await (await request("/api/auth/session")).json()).user.id,
      user.id,
    );
    async function api(path, payload, status = 200, headers = {}) {
      const res = await request(
        path,
        payload
          ? {
              method: "POST",
              headers: { "Content-Type": "application/json", ...headers },
              body: JSON.stringify(payload),
            }
          : {},
      );
      const json = await res.json();
      assert.equal(res.status, status, json.error);
      return json;
    }
    return { ...user, request, api };
  }
  const owner = await account(),
    member = await account(),
    viewer = await account(),
    guest = await account();
  async function board(title) {
    const b = await db.board.create({
      data: {
        title,
        members: { create: { userId: owner.id, role: "OWNER" } },
        lists: { create: { title: "Inbox", position: 1n } },
      },
      include: { lists: true },
    });
    boards.push(b.id);
    return b;
  }
  const main = await board("Access test"),
    other = await board("Other board");
  const path = "/api/boards/" + main.id + "/members",
    foreign = "/api/boards/" + other.id + "/members",
    accept = "/api/invitations/accept";
  const createInvite = async (person, role = "MEMBER") => {
    const { path: link } = await owner.api(path, {
      op: "invite",
      email: person.email,
      role,
    });
    const token = link.split("#")[1];
    assert.match(token, /^[\w-]{43}$/);
    const saved = await db.invitation.findUniqueOrThrow({
      where: { tokenHash: createHash("sha256").update(token).digest("hex") },
    });
    assert.equal(saved.email, person.email);
    assert.ok(saved.expiresAt > Date.now());
    return { token, id: saved.id };
  };
  assert.equal((await fetch(origin + path)).status, 401);
  const oversizedAuth = await owner.request("/api/auth/callback/credentials", {
    method: "POST",
    body: new URLSearchParams({ padding: "x".repeat(16384) }),
  });
  assert.equal(oversizedAuth.status, 413);
  const missingOrigin = await fetch(origin + "/login", {
    method: "POST",
    body: new URLSearchParams(),
  });
  assert.equal(missingOrigin.status, 403);
  const privateHeaders = (await owner.request("/account")).headers;
  assert.equal(privateHeaders.get("x-frame-options"), "DENY");
  assert.match(
    privateHeaders.get("content-security-policy"),
    /frame-ancestors 'none'/,
  );
  assert.equal(privateHeaders.get("x-content-type-options"), "nosniff");
  const large = await owner.request(path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ padding: "x".repeat(4096) }),
  });
  assert.equal(large.status, 413);
  assert.deepEqual(
    await guest.api(path, { op: "leave" }, 403),
    await guest.api("/api/boards/no-test-board/members", { op: "leave" }, 403),
  );
  await guest.api(path, null, 403);
  await owner.api(path, { op: "leave" }, 403);
  await owner.api(
    path,
    { op: "invite", email: guest.email, role: "OWNER" },
    400,
  );
  await owner.api(
    path,
    { op: "invite", email: guest.email, role: "VIEWER" },
    403,
    { origin: "https://elsewhere.invalid" },
  );
  for (const [person, role] of [
    [member, "MEMBER"],
    [viewer, "VIEWER"],
  ]) {
    const { token } = await createInvite(person, role);
    await guest.api(accept, { token }, 409);
    assert.equal((await person.api(accept, { token })).boardId, main.id);
    await person.api(accept, { token }, 409);
  }
  const pending = await createInvite(guest, "VIEWER");
  for (const person of [viewer, member]) {
    const roster = await person.api(path);
    assert.equal(roster.members.length, 3);
    assert.deepEqual(roster.invitations, []);
    for (const payload of [
      { op: "role", userId: person.id, role: "MEMBER" },
      { op: "remove", userId: owner.id },
      { op: "transfer", userId: person.id },
      { op: "invite", email: guest.email, role: "MEMBER" },
      { op: "revoke", invitationId: pending.id },
    ]) {
      await person.api(path, payload, 403);
    }
    await person.api(foreign, null, 403);
  }
  await owner.api(foreign, { op: "revoke", invitationId: pending.id }, 409);
  await owner.api(foreign, { op: "transfer", userId: member.id }, 409);
  await owner.api(path, { op: "remove", userId: owner.id }, 403);
  await owner.api(path, { op: "revoke", invitationId: pending.id });
  await guest.api(accept, { token: pending.token }, 409);
  const expired = await createInvite(guest);
  await db.invitation.update({
    where: { id: expired.id },
    data: {
      createdAt: new Date(Date.now() - 86400000),
      expiresAt: new Date(Date.now() - 1000),
    },
  });
  await guest.api(accept, { token: expired.token }, 409);
  await owner.api(path, { op: "role", userId: viewer.id, role: "MEMBER" });
  assert.equal((await viewer.api(path)).role, "MEMBER");
  await owner.api(path, { op: "role", userId: viewer.id, role: "VIEWER" });
  // Submit the same legitimate card action as three independently authenticated actors.
  const page = "/boards/" + main.id;
  const html = await (await owner.request(page)).text();
  async function submitAction(person, label, fields) {
    const form = html
      .match(/<form\b[^>]*>[\s\S]*?<\/form>/g)
      .find((f) => f.includes(label));
    assert.ok(form, label);
    const data = new FormData();
    for (const tag of form.match(/<input\b[^>]*>/g) ?? []) {
      const name = tag.match(/name="([^"]+)"/)?.[1];
      if (name?.startsWith("$ACTION"))
        data.append(
          name,
          (tag.match(/value="([^"]*)"/)?.[1] ?? "")
            .replaceAll("&quot;", '"')
            .replaceAll("&amp;", "&"),
        );
    }
    for (const [key, val] of Object.entries(fields)) data.append(key, val);
    const result = await person.request(page, { method: "POST", body: data });
    assert.ok(result.status < 400);
  }
  for (const person of [viewer, member]) {
    await submitAction(person, "Star board", {
      operation: "archive",
      boardId: main.id,
    });
    assert.equal(
      (await db.board.findUniqueOrThrow({ where: { id: main.id } })).archivedAt,
      null,
    );
  }
  async function createCard(person) {
    await submitAction(person, "Create card", {
      op: "create",
      title: person.email,
      listId: main.lists[0].id,
      boardId: main.id,
    });
    return db.card.count({ where: { boardId: main.id, title: person.email } });
  }
  assert.equal(await createCard(owner), 1);
  assert.equal(await createCard(member), 1);
  assert.equal(await createCard(viewer), 0);
  const ownCard = await db.card.findFirstOrThrow({
    where: { boardId: main.id, title: owner.email },
  });
  const edit = {
    op: "edit",
    boardId: main.id,
    listId: ownCard.listId,
    cardId: ownCard.id,
    title: "Permission check",
    priority: "HIGH",
    description: "",
    startsAt: "",
    dueAt: "",
  };
  await submitAction(viewer, "Create card", edit);
  assert.equal(
    (await db.card.findUniqueOrThrow({ where: { id: ownCard.id } })).title,
    owner.email,
  );
  // Comments are append-only. Only the authenticated actor and scoped card are persisted.
  const comment = {
    op: "comment",
    boardId: main.id,
    listId: ownCard.listId,
    cardId: ownCard.id,
    body: "Regression note",
    authorId: owner.id,
  };
  await submitAction(member, "Create card", comment);
  const note = await db.comment.findFirstOrThrow({
    where: { cardId: ownCard.id, body: comment.body },
  });
  assert.equal(note.authorId, member.id);
  const plainText =
    "Owner's <em>review</em> [reference](https://example.invalid/fixture)";
  await submitAction(member, "Create card", {
    ...edit,
    title: owner.email,
    description: plainText,
  });
  const detail = await (
    await viewer.request(
      page + "?list=" + ownCard.listId + "&card=" + ownCard.id,
    )
  ).text();
  assert.match(detail, /Owner(?:&#x27;|&#39;|')s &lt;em&gt;review&lt;\/em&gt;/);
  assert.ok(!detail.includes('href="https://example.invalid/fixture"'));
  const literalSearch = await viewer.request(
    "/api/search?q=" + encodeURIComponent("Owner's <em>review"),
  );
  assert.equal(literalSearch.status, 200);
  assert.deepEqual(
    (await literalSearch.json()).map((card) => card.id),
    [ownCard.id],
  );
  await submitAction(member, "Create card", {
    ...comment,
    boardId: other.id,
    listId: other.lists[0].id,
    commentId: note.id,
    body: "Unexpected note",
  });
  assert.equal(await db.comment.count({ where: { cardId: ownCard.id } }), 1);
  const searchUrl = "/api/search?q=" + encodeURIComponent(owner.email);
  for (const actor of [owner, member, viewer, guest]) {
    const result = await actor.request(searchUrl);
    assert.equal(result.status, 200);
    assert.equal(
      (await result.json()).some(
        (hit) => hit.boardId === main.id && hit.title === owner.email,
      ),
      actor !== guest,
    );
  }
  for (const actor of [owner, member, viewer]) {
    const summary = await (await actor.request(page + "/summary")).text();
    assert.ok(summary.includes("Standard project overview"));
    assert.equal(
      summary.includes(">Generate AI summary</button>"),
      actor !== viewer,
    );
  }
  assert.ok(
    !(await (await guest.request(page + "/summary")).text()).includes(
      "Standard project overview",
    ),
  );
  const analytics = page + "/analytics";
  for (const actor of [owner, member, viewer]) {
    const response = await actor.request(analytics);
    assert.equal(response.status, 200);
    assert.match(await response.text(), /Upcoming deadlines/);
  }
  assert.doesNotMatch(
    await (await guest.request(analytics)).text(),
    /Upcoming deadlines/,
  );
  const timeline = page + "/activity";
  const feed = await (await viewer.request(timeline)).text();
  assert.ok(
    feed.includes("invited a collaborator") &&
      feed.includes("joined the board") &&
      feed.includes("changed a collaborator"),
  );
  assert.ok(!feed.includes(pending.token));
  assert.equal(
    (await viewer.request("/api/boards/" + main.id + "/revision")).status,
    200,
  );
  await owner.api(path, { op: "remove", userId: viewer.id });
  assert.equal(
    (await viewer.request("/api/boards/" + main.id + "/revision")).status,
    403,
  );
  assert.ok(
    !(await (await viewer.request(timeline)).text()).includes(
      "joined the board",
    ),
  );
  assert.ok(
    (await (await member.request(timeline)).text()).includes(
      "removed a collaborator",
    ),
  );

  await viewer.api(path, null, 403);
  assert.doesNotMatch(
    await (await viewer.request(analytics)).text(),
    /Upcoming deadlines/,
  );
  const before = await createInvite(viewer);
  // Two requests made with the same owner session race for the board lock.
  const concurrent = await Promise.all(
    [1, 2].map(() =>
      owner.request(path, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ op: "transfer", userId: member.id }),
      }),
    ),
  );
  assert.deepEqual(concurrent.map((r) => r.status).sort(), [200, 403]);
  assert.equal((await owner.api(path)).role, "MEMBER");
  assert.equal((await member.api(path)).role, "OWNER");
  await viewer.api(accept, { token: before.token }, 409);
  await owner.api(path, { op: "transfer", userId: owner.id }, 403);
  await owner.api(path, { op: "leave" });
  await owner.api(path, null, 403);
  await assert.rejects(
    db.boardMember.delete({
      where: { boardId_userId: { boardId: main.id, userId: member.id } },
    }),
  );
  await assert.rejects(
    db.boardMember.create({
      data: { boardId: main.id, userId: guest.id, role: "OWNER" },
    }),
  );
  assert.equal(
    await db.boardMember.count({ where: { boardId: main.id, role: "OWNER" } }),
    1,
  );
  const browserSession = await db.session.findFirstOrThrow({
    where: { userId: guest.id },
  });
  const otherDevice = await account(guest);
  assert.match(browserSession.sessionToken, /^[a-f0-9]{64}$/);
  const { csrfToken } = await (await guest.request("/api/auth/csrf")).json();
  await guest.request("/api/auth/signout", {
    method: "POST",
    body: new URLSearchParams({ csrfToken }),
  });
  assert.equal(await db.session.count({ where: { id: browserSession.id } }), 0);
  assert.equal((await guest.request("/api/search?q=Inbox")).status, 401);
  assert.equal((await otherDevice.request("/api/search?q=Inbox")).status, 200);
  // Server expiry is authoritative even while the browser still has a valid cookie.
  await db.session.updateMany({
    where: { userId: member.id },
    data: { expires: new Date(0) },
  });
  assert.equal((await member.request(path)).status, 401);
});

test("registration creates a hashed credential that authenticates through Auth.js", async (t) => {
  const db = getDatabase();
  await assertTestDatabase(db);
  t.after(() => db.$disconnect());
  const email = randomBytes(12).toString("hex") + "@example.test";
  const password = randomBytes(24).toString("hex");
  const signup = await fetch(origin + "/register");
  const { JSDOM } = await import("jsdom");
  const dom = new JSDOM(await signup.text());
  const element = dom.window.document.querySelector(
    'form:has(input[name="email"])',
  );
  assert.ok(element);
  const form = new FormData();
  for (const input of element.querySelectorAll('input[type="hidden"]'))
    form.append(input.name, input.value);
  dom.window.close();
  for (const [k, v] of Object.entries({
    name: "Registration fixture",
    email,
    password,
  }))
    form.set(k, v);
  const created = await fetch(origin + "/register", {
    method: "POST",
    headers: { origin },
    body: form,
    redirect: "manual",
  });
  assert.equal(
    new URL(created.headers.get("location"), origin).pathname,
    "/login",
  );
  const user = await db.user.findUniqueOrThrow({
    where: { email },
    select: { id: true, passwordHash: true },
  });
  assert.match(user.passwordHash, /^\$2[ab]\$/);
  const csrf = await fetch(origin + "/api/auth/csrf");
  const { csrfToken } = await csrf.json();
  const cookiePairs = (response) =>
    response.headers
      .getSetCookie()
      .map((c) => c.split(";")[0])
      .join("; ");
  const login = await fetch(origin + "/api/auth/callback/credentials", {
    method: "POST",
    headers: { origin, cookie: cookiePairs(csrf) },
    body: new URLSearchParams({ csrfToken, email, password }),
    redirect: "manual",
  });
  const session = await (
    await fetch(origin + "/api/auth/session", {
      headers: { cookie: cookiePairs(login) },
    })
  ).json();
  assert.equal(session.user.id, user.id);
  assert.equal(session.user.email, email);
  assert.ok(!JSON.stringify(session).includes(user.passwordHash));
});
