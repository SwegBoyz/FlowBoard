// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { CardPreview } from "@/features/cards/card-ui";
vi.mock("@/features/cards/actions", () => ({ cardAction: vi.fn() }));
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});
const base = {
  id: "task",
  title: "Ship",
  description: null,
  priority: "HIGH" as const,
  dueAt: new Date("2026-01-01T23:59Z"),
  completedAt: null,
  archivedAt: null,
  labels: [],
  assignments: [],
  checklistTotal: 2,
  checklistDone: 1,
  _count: { comments: 2 },
};
it.each([
  ["open yesterday", false, null, base.dueAt, true, false],
  ["due today", false, null, new Date("2026-01-02T00:00Z"), false, false],
  ["complete by list", true, null, base.dueAt, false, true],
  ["explicit completion", false, new Date(), base.dueAt, false, true],
  ["unscheduled", false, null, null, false, false],
] as const)(
  "%s: completion and overdue indicators",
  (_, completeList, completedAt, dueAt, overdue, complete) => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-01-02T00:01Z"));
    render(
      <CardPreview
        boardId="board"
        listId="list"
        completeList={completeList}
        card={{ ...base, completedAt, dueAt }}
      />,
    );
    expect(screen.getByRole("img", { name: "2 comments" })).toBeDefined();
    expect(!!screen.queryByText(/Overdue/)).toBe(overdue);
    expect(!!screen.queryByRole("img", { name: "Complete" })).toBe(complete);
    expect(
      screen.getByRole("img", { name: "Checklist 1 of 2" }).textContent,
    ).toContain("1/2");
  },
);
