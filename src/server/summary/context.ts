import { completionPercentage } from "@/lib/completion";
import "server-only";
import { summaryDataHash } from "@/server/summary/hash";
import type { Prisma } from "@/generated/prisma/client";
import { readAnalyticsSnapshot } from "@/server/services/analytics";
import type { Section } from "@/features/summary/model";

export async function summaryContext(
  tx: Prisma.TransactionClient,
  boardId: string,
  now = new Date(),
) {
  const analytics = await readAnalyticsSnapshot(tx, boardId, now, "summary");
  const { today, totals } = analytics;
  const active = { boardId, archivedAt: null, list: { archivedAt: null } };
  const open = {
    ...active,
    completedAt: null,
    list: { archivedAt: null, completesCards: false },
  };
  const checklist = await tx.checklistItem.aggregate({
    where: { card: active },
    _count: { _all: true, completedAt: true },
  });
  const select = { id: true, title: true, dueAt: true } as const;
  const milestones = await tx.card.findMany({
    where: {
      ...active,
      OR: [{ completedAt: { not: null } }, { list: { completesCards: true } }],
    },
    select,
    orderBy: [{ completedAt: { sort: "desc", nulls: "last" } }, { id: "asc" }],
    take: 5,
  });
  const urgent = await tx.card.findMany({
    where: { ...open, priority: { in: ["URGENT", "HIGH"] } },
    select: { ...select, priority: true },
    orderBy: [
      { priority: "desc" },
      { dueAt: { sort: "asc", nulls: "last" } },
      { id: "asc" },
    ],
    take: 6,
  });
  const late = await tx.card.findMany({
    where: { ...open, dueAt: { lt: new Date(today) } },
    select,
    orderBy: [{ dueAt: "asc" }, { id: "asc" }],
    take: 5,
  });
  const high = analytics.priorities.find((p) => p.priority === "HIGH")!.count;
  const urgentCount = analytics.priorities.find(
    (p) => p.priority === "URGENT",
  )!.count;
  const items = checklist._count._all,
    checked = checklist._count.completedAt;
  const facts = {
    ...totals,
    high,
    urgent: urgentCount,
    items,
    checked,
    checklistPercentage: completionPercentage(checked, items),
    deadlines: analytics.deadlines.map((d) => ({
      id: d.id,
      title: d.title,
      date: d.date,
    })),
    workload: analytics.workload.map((m) => ({ name: m.name, count: m.count })),
  };
  // Provider-bound facts contain only controlled codes, quantities and dates.
  // All user-authored text, including names and titles, stays in the local map.
  const evidence: {
    id: string;
    signal: string;
    value: number | string;
    allowed: Section[];
    text: string;
    subject?: string;
  }[] = [];
  const subjects = new Map<string, string>();
  function add(
    signal: string,
    value: number | string,
    allowed: Section[],
    text: string,
    localId?: string,
  ) {
    if (localId && !subjects.has(localId))
      subjects.set(localId, "T" + (subjects.size + 1));
    evidence.push({
      ...(localId ? { subject: subjects.get(localId) } : {}),
      id: "E" + (evidence.length + 1),
      signal,
      value,
      allowed,
      text,
    });
  }
  add(
    "completion_percentage",
    totals.percentage,
    ["executive", "progress"],
    `${totals.completed} of ${totals.total} tasks are complete (${totals.percentage}%).`,
  );
  add(
    "pending",
    totals.pending,
    ["executive", "progress"],
    `${totals.pending} tasks are pending and ${totals.inProgress} are in progress.`,
  );
  add(
    "checklist_percentage",
    facts.checklistPercentage,
    ["progress"],
    items
      ? `${checked} of ${items} checklist items are complete.`
      : "There are no checklist items on active cards.",
  );
  add(
    "overdue",
    totals.overdue,
    ["executive", "risks"],
    `${totals.overdue} open tasks are past their due date.`,
  );
  add(
    "high_priority",
    high,
    ["executive", "priorities"],
    `${high} tasks have high priority and ${urgentCount} have urgent priority.`,
  );
  if (totals.overdue > 0)
    add(
      "schedule_pressure",
      totals.overdue,
      ["executive", "risks"],
      "Past-due work suggests schedule pressure. Confirm which deadlines still apply.",
    );
  if (totals.total > 0 && totals.total === totals.completed)
    add(
      "all_active_work_complete",
      totals.completed,
      ["executive", "progress"],
      "Every active task meets the board’s completion criteria.",
    );
  for (const c of milestones)
    add(
      "completed_task",
      1,
      ["milestones", "progress"],
      `Completed: ${c.title}.`,
      c.id,
    );
  for (const c of urgent) {
    add(
      "open_" + c.priority.toLowerCase(),
      1,
      ["priorities"],
      `${c.title} is open with ${c.priority.toLowerCase()} priority.`,
      c.id,
    );
    add(
      "recommend_priority_review",
      c.priority,
      ["actions", "week"],
      `Review the next step for ${c.title} with its owner.`,
      c.id,
    );
  }
  for (const c of late) {
    const date = c.dueAt!.toISOString().slice(0, 10);
    add(
      "overdue_task",
      date,
      ["risks", "priorities"],
      `${c.title} was due ${date} and is still open.`,
      c.id,
    );
    add(
      "possible_schedule_slip",
      date,
      ["blockers"],
      `The missed deadline on ${c.title} may indicate a scheduling or handoff issue. Confirm the cause with the team.`,
      c.id,
    );
    add(
      "recommend_replan",
      date,
      ["actions", "week"],
      `Agree on a recovery plan for ${c.title}.`,
      c.id,
    );
  }
  for (const d of facts.deadlines) {
    add(
      "upcoming_deadline",
      d.date,
      ["risks", "priorities"],
      `${d.title} is due ${d.date}.`,
      d.id,
    );
    if (Date.parse(d.date) - Date.parse(today) < 7 * 86400000)
      add(
        "recommend_upcoming_review",
        d.date,
        ["actions", "week"],
        `Check readiness for ${d.title} ahead of ${d.date}.`,
        d.id,
      );
  }
  for (const [i, m] of facts.workload.slice(0, 8).entries())
    add(
      "member_" + (i + 1) + "_open_assignments",
      m.count,
      ["workload", "executive"],
      `${m.name} has ${m.count} open assignments.`,
    );
  if (
    facts.workload.length > 1 &&
    facts.workload[0].count > facts.workload.at(-1)!.count
  ) {
    add(
      "possible_uneven_load",
      facts.workload[0].count,
      ["blockers", "workload"],
      `The assignment counts suggest checking capacity with ${facts.workload[0].name}. Effort per task is unknown.`,
    );
    add(
      "recommend_capacity_check",
      facts.workload[0].count,
      ["actions", "week"],
      `Check ${facts.workload[0].name}’s capacity before assigning further work.`,
    );
  }
  if (totals.total > totals.completed)
    add(
      "recommend_review_open_work",
      totals.total - totals.completed,
      ["actions", "week"],
      "Review outstanding work and agree on the next deliverable.",
    );
  const payload = {
    asOf: today,
    metrics: {
      ...totals,
      high,
      urgent: urgentCount,
      checklistTotal: items,
      checklistCompleted: checked,
      checklistPercentage: facts.checklistPercentage,
      memberCount: facts.workload.length,
    },
    evidence: evidence.map(({ id, signal, value, allowed, subject }) => ({
      id,
      signal,
      value,
      allowed,
      subject,
    })),
  };
  const hash = summaryDataHash(today, facts, evidence);
  return { board: analytics.board, today, facts, evidence, payload, hash };
}
export type SummaryContext = Awaited<ReturnType<typeof summaryContext>>;
