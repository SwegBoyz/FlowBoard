import { completionPercentage } from "@/lib/completion";
import { expect, it, describe } from "vitest";
import { can } from "@/features/membership/permissions";
import type { Permission } from "@/features/membership/permissions";
import { createBoardSchema } from "@/server/validation/boards";
import { registration } from "@/server/validation/auth";
import { projectMove } from "@/features/movement/model";
import { invitationExpired } from "@/features/membership/invitation";
import { decision, sections } from "@/features/summary/model";
import { summaryDataHash } from "@/server/summary/hash";

describe("board permissions", () => {
  it.each([
    [
      "VIEWER",
      ["view", "analytics", "readSummaries", "preferences", "leave"],
      [
        "cards",
        "lists",
        "move",
        "generateSummary",
        "settings",
        "transfer",
        "invite",
        "remove",
        "changeRole",
      ],
    ],
    [
      "MEMBER",
      ["cards", "move", "lists", "generateSummary", "leave"],
      ["settings", "transfer", "invite", "remove", "changeRole"],
    ],
    [
      "OWNER",
      [
        "cards",
        "generateSummary",
        "settings",
        "transfer",
        "invite",
        "remove",
        "changeRole",
      ],
      ["leave"],
    ],
  ] as const)("%s capabilities", (role, allowed, denied) => {
    for (const p of allowed) expect(can(role, p as Permission)).toBe(true);
    for (const p of denied) expect(can(role, p as Permission)).toBe(false);
  });
});
it("accepts normalized registration and rejects short passwords", () => {
  const user = {
    name: " Alice ",
    email: " ALICE@EXAMPLE.COM ",
    password: "a valid long password",
  };
  expect(registration.parse(user)).toMatchObject({
    name: "Alice",
    email: "alice@example.com",
  });
  expect(registration.safeParse({ ...user, password: "short" }).success).toBe(
    false,
  );
});
it("rejects board ownership fields and unknown templates", () => {
  expect(createBoardSchema.parse({ title: " Release " }).title).toBe("Release");
  for (const extra of [{ ownerId: "someone" }, { template: "missing" }])
    expect(
      createBoardSchema.safeParse({ title: "Release", ...extra }).success,
    ).toBe(false);
});
const card = (id: string) => ({ id, archivedAt: null });
const lanes = [
  { ...card("todo"), cards: [card("a"), card("b")] },
  { ...card("done"), cards: [] },
];
const move = {
  kind: "card",
  id: "a",
  from: "todo",
  to: "todo",
  beforeId: null,
} as const;
it("reorders to the tail without mutating the previous order", () => {
  expect(projectMove(lanes, move)[0].cards.map((c) => c.id)).toEqual([
    "b",
    "a",
  ]);
  expect(lanes[0].cards.map((c) => c.id)).toEqual(["a", "b"]);
});
it("moves to an empty list without losing or duplicating a card", () => {
  expect(
    projectMove(lanes, { ...move, to: "done" }).map((l) =>
      l.cards.map((c) => c.id),
    ),
  ).toEqual([["b"], ["a"]]);
});
it("keeps original order for a missing destination or anchor", () => {
  expect(projectMove(lanes, { ...move, to: "missing" })).toBe(lanes);
  expect(projectMove(lanes, { ...move, beforeId: "missing" })).toBe(lanes);
});
it("expires invitations exactly at their deadline", () => {
  const deadline = new Date(1000);
  expect(
    [999, 1000, 1001].map((n) => invitationExpired(deadline, new Date(n))),
  ).toEqual([false, true, true]);
});
it("requires supported health, evidence and bounded AI sections", () => {
  const valid = {
    ...Object.fromEntries(sections.map((k) => [k, ["E1"]])),
    health: "ON_TRACK",
  };
  expect(decision.safeParse(valid).success).toBe(true);
  for (const change of [
    { health: "UNKNOWN" },
    { executive: [] },
    { week: ["a", "b", "c", "d"] },
    { instructions: "ignored" },
  ])
    expect(decision.safeParse({ ...valid, ...change }).success).toBe(false);
});
it("reuses identical summary context and invalidates changed facts, evidence or date", () => {
  const hash = summaryDataHash("2026-01-01", { total: 3 }, [{ id: "E1" }]);
  expect(summaryDataHash("2026-01-01", { total: 3 }, [{ id: "E1" }])).toBe(
    hash,
  );
  for (const changed of [
    summaryDataHash("2026-01-02", { total: 3 }, [{ id: "E1" }]),
    summaryDataHash("2026-01-01", { total: 4 }, [{ id: "E1" }]),
    summaryDataHash("2026-01-01", { total: 3 }, [{ id: "E2" }]),
  ])
    expect(changed).not.toBe(hash);
});

it("reports zero for empty work and rounds partial completion consistently", () => {
  expect(completionPercentage(0, 0)).toBe(0);
  expect(completionPercentage(2, 3)).toBe(66.7);
  expect(completionPercentage(3, 3)).toBe(100);
});
