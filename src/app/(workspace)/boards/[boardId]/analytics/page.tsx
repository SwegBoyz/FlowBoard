import Image from "next/image";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { CalendarDays, CheckCheck, Clock3, Layers3 } from "lucide-react";
import { auth } from "@/auth";
import { projectAnalytics } from "@/server/services/analytics";
import { PermissionError } from "@/server/services/permission";
import { BoardSync } from "@/features/activity/board-sync";
import { StatusDonut, CompletionChart } from "@/features/analytics/charts";
const panel = "surface min-w-0 p-4 sm:p-5";
const note = "mt-1 text-sm text-muted-foreground";
function Bars({
  rows,
}: {
  rows: { id: string; label: string; count: number }[];
}) {
  const max = rows.reduce((n, row) => Math.max(n, row.count), 1);
  return (
    <ul className="mt-4 max-h-80 space-y-3 overflow-auto">
      {rows.map((row) => (
        <li key={row.id}>
          <div className="mb-1 flex items-baseline justify-between gap-3 text-sm">
            <span className="break-all">{row.label}</span>
            <strong className="tabular-nums">{row.count}</strong>
          </div>
          <div className="h-1.5 overflow-hidden rounded-full bg-secondary">
            <div
              className="h-full rounded-full bg-primary/75"
              style={{ width: (100 * row.count) / max + "%" }}
            />
          </div>
        </li>
      ))}
    </ul>
  );
}
export default async function AnalyticsPage({
  params,
}: {
  params: Promise<{ boardId: string }>;
}) {
  const actor = (await auth())?.user?.id;
  if (!actor) redirect("/login");
  const { boardId } = await params;
  const data = await projectAnalytics(actor, boardId).catch((e) => {
    if (e instanceof PermissionError) notFound();
    throw e;
  });
  const { totals } = data,
    path = "/boards/" + encodeURIComponent(boardId);
  const statuses = [
    { name: "Completed", value: totals.completed, fill: "#21977d" },
    { name: "In progress", value: totals.inProgress, fill: "#7163d2" },
    { name: "Pending", value: totals.pending, fill: "#9ba7b8" },
  ];
  return (
    <div className="mx-auto max-w-6xl space-y-5 p-5 sm:p-9">
      <BoardSync
        boardId={boardId}
        version={data.board.version}
        day={data.today}
      />
      <header>
        <Link
          className="text-sm text-muted-foreground hover:underline"
          href={path}
        >
          ← {data.board.title}
        </Link>
        <h1 className="mt-4 text-2xl font-semibold tracking-tight">
          Project analytics
        </h1>
        <p className={note}>
          Active cards and lists as of {data.today} (UTC). Open tasks due before
          today are overdue.
        </p>
      </header>
      {totals.total === 0 && (
        <div className="flex items-center gap-5 rounded-xl border bg-card p-4">
          <Image
            src="/illustrations/analytics.webp"
            alt=""
            width={480}
            height={480}
            sizes="96px"
            className="size-24 shrink-0 rounded-lg object-cover dark:brightness-90"
          />
          <p className="text-sm text-muted-foreground">
            Add a task to this board to start tracking progress.
          </p>
        </div>
      )}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          { label: "Total tasks", value: totals.total, Icon: Layers3 },
          {
            label: "Completed tasks",
            value: totals.completed,
            Icon: CheckCheck,
          },
          {
            label: "In-progress tasks",
            value: totals.inProgress,
            Icon: Clock3,
          },
          { label: "Overdue tasks", value: totals.overdue, Icon: CalendarDays },
        ].map(({ label, value, Icon }) => (
          <section key={label} className={panel}>
            <h2 className="flex items-center justify-between gap-2 text-sm text-muted-foreground">
              {label}
              <Icon size={16} aria-hidden />
            </h2>
            <p className="mt-2 text-2xl font-semibold tabular-nums">{value}</p>
          </section>
        ))}
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <section className={panel}>
          <h2 className="font-semibold">Task status</h2>
          <div className="mt-4 flex flex-wrap items-center justify-around gap-4">
            <StatusDonut data={statuses} total={totals.total} />
            <dl className="min-w-36 grow space-y-3">
              {statuses.map((s) => (
                <div
                  key={s.name}
                  className="flex items-center justify-between gap-3 text-sm"
                >
                  <dt className="flex items-center gap-2">
                    <span
                      className="size-2.5 rounded-full"
                      style={{ background: s.fill }}
                    />
                    {s.name}
                  </dt>
                  <dd className="tabular-nums">{s.value}</dd>
                </div>
              ))}
            </dl>
          </div>
          <div className="mt-4 flex justify-between border-t pt-3 text-sm">
            <label htmlFor="completion">Project completion</label>
            <strong>{totals.percentage}%</strong>
          </div>
          <progress
            id="completion"
            className="mt-2 h-2 w-full accent-primary"
            max="100"
            value={totals.percentage}
          />
          <p className={note}>
            Completed includes cards marked complete or in a completed list.
            Open cards in designated in-progress lists are in progress. Other
            open cards are pending.
          </p>
        </section>
        <section className={panel}>
          <h2 className="font-semibold">Upcoming deadlines</h2>
          <p className={note}>
            Up to eight open tasks due in the next 14 days, including today
            (UTC).
          </p>
          {data.deadlines.length ? (
            <ul className="mt-3 divide-y">
              {data.deadlines.map((c) => (
                <li
                  key={c.id}
                  className="flex items-center justify-between gap-3 py-2.5 text-sm"
                >
                  <Link
                    className="min-w-0 break-words hover:underline"
                    href={
                      path +
                      "?" +
                      new URLSearchParams({ list: c.listId, card: c.id })
                    }
                  >
                    {c.title}
                  </Link>
                  <time
                    className="shrink-0 tabular-nums text-muted-foreground"
                    dateTime={c.date}
                  >
                    {c.date}
                  </time>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-6 text-sm">
              No upcoming deadlines in this window.
            </p>
          )}
        </section>
        <section className={panel}>
          <h2 className="font-semibold">Tasks by list</h2>
          {data.lists.length ? (
            <Bars
              rows={data.lists.map((l) => ({
                id: l.id,
                label: l.title,
                count: l.count,
              }))}
            />
          ) : (
            <p className={note}>No active lists.</p>
          )}
        </section>
        <section className={panel}>
          <h2 className="font-semibold">Tasks by priority</h2>
          <Bars
            rows={data.priorities.map((p) => ({
              id: p.priority,
              label: p.priority[0] + p.priority.slice(1).toLowerCase(),
              count: p.count,
            }))}
          />
        </section>
        <section className={panel}>
          <h2 className="font-semibold">Member workload</h2>
          <p className={note}>
            Open assignments per person. Shared tasks count once for each
            assignee.
          </p>
          <Bars
            rows={data.workload.map((m) => ({
              id: m.id,
              label: m.name,
              count: m.count,
            }))}
          />
        </section>
        <section className={panel}>
          <h2 className="font-semibold">Completion history</h2>
          <p className={note}>
            Recorded completion events over the last 30 UTC days. Completing a
            reopened card counts again.
          </p>
          {data.history.length > 1 ? (
            <>
              <CompletionChart days={data.history} />
              <details className="mt-3 text-sm">
                <summary className="cursor-pointer">Daily counts</summary>
                <dl>
                  {data.history.map((d) => (
                    <div key={d.date} className="flex justify-between py-1">
                      <dt>{d.date}</dt>
                      <dd>{d.count}</dd>
                    </div>
                  ))}
                </dl>
              </details>
            </>
          ) : (
            <p className="mt-5 rounded-lg bg-muted p-3 text-sm">
              {data.history.length
                ? `${data.history[0].count} completion ${data.history[0].count === 1 ? "event" : "events"} on ${data.history[0].date}. A trend needs a second recorded day.`
                : "No completion events recorded in this period."}
            </p>
          )}
        </section>
      </div>
    </div>
  );
}
