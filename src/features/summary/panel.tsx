"use client";
import Image from "next/image";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Copy, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { requestSummary } from "./actions";
import { headings } from "./model";
import type { summaryPage } from "@/server/summary/service";
type Data = Awaited<ReturnType<typeof summaryPage>>;
const panel = "surface p-4 sm:p-6";
export function SummaryPanel({
  boardId,
  data,
}: {
  boardId: string;
  data: Data;
}) {
  const { facts, summary } = data,
    router = useRouter();
  const [pending, start] = useTransition(),
    [message, setMessage] = useState(""),
    [error, setError] = useState("");
  const metrics = [
    ["Total tasks", facts.total],
    ["Completed", facts.completed],
    ["Completion", facts.percentage + "%"],
    ["Pending", facts.pending],
    ["In progress", facts.inProgress],
    ["Overdue", facts.overdue],
    ["High priority", facts.high],
    ["Urgent priority", facts.urgent],
    [
      "Checklist",
      facts.checked +
        " / " +
        facts.items +
        (facts.items ? " (" + facts.checklistPercentage + "%)" : ""),
    ],
  ];
  const path = "/boards/" + encodeURIComponent(boardId) + "/summary";
  const stamp = (d: Date) =>
    d.toISOString().slice(0, 16).replace("T", " ") + " UTC";
  const overview = [
    "Standard project overview",
    ...metrics.map(([k, v]) => k + ": " + v),
    ...facts.deadlines.map((d) => d.date + " · " + d.title),
    ...facts.workload.map(
      (m) => m.name + " · " + m.count + " open assignments",
    ),
  ];
  const report = summary?.report;
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(
        (summary
          ? [
              "AI board summary",
              stamp(summary.date),
              ...(summary.stale ? ["Potentially outdated"] : []),
              "Project health: " + summary.report.health,
              "Completion at generation: " + summary.report.completion + "%",
              ...summary.report.sections.flatMap((s) => [
                headings[s.key],
                ...s.lines,
              ]),
            ]
          : overview
        ).join("\n"),
      );
      setMessage("Copied to clipboard.");
    } catch {
      setError("Clipboard unavailable. Select and copy the text instead.");
    }
  };
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-3">
        {data.editable && (
          <Button
            disabled={pending || !data.enabled || !facts.total}
            onClick={() =>
              start(async () => {
                setMessage("");
                setError("");
                try {
                  const result = await requestSummary(boardId);
                  if ("error" in result) {
                    setError(result.error!);
                    return;
                  }
                  router.replace(
                    path + "?report=" + encodeURIComponent(result.id),
                  );
                  router.refresh();
                  setMessage(
                    result.cached
                      ? "Reused the saved summary."
                      : "Summary saved.",
                  );
                } catch {
                  setError(
                    "Generation failed. The standard overview is available.",
                  );
                }
              })
            }
          >
            <Sparkles size={15} />
            {pending
              ? "Generating…"
              : summary
                ? "Regenerate"
                : "Generate AI summary"}
          </Button>
        )}
        <Button variant="ghost" onClick={copy}>
          <Copy size={15} />
          Copy summary
        </Button>
      </div>
      {message && (
        <p role="status" className="text-sm">
          {message}
        </p>
      )}
      {error && (
        <p
          role="alert"
          className="rounded-lg border p-3 text-sm text-destructive"
        >
          {error}
        </p>
      )}
      {!data.enabled && (
        <p className="text-sm text-muted-foreground">
          AI generation is unavailable. The standard project overview uses
          current board records.
        </p>
      )}
      {summary && report ? (
        <article className={panel}>
          <header className="border-b pb-4">
            <p className="text-xs font-medium text-primary">AI assessment</p>
            <h2 className="mt-1 text-xl font-semibold">
              {
                {
                  ON_TRACK: "On track",
                  AT_RISK: "At risk",
                  CRITICAL: "Critical",
                }[report.health]
              }
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              {report.completion}% complete at generation · Generated{" "}
              {stamp(summary.date)}
            </p>
            {summary.stale && (
              <p className="mt-2 text-sm font-medium">
                Potentially outdated · Board data has changed since generation.
              </p>
            )}
          </header>
          <div className="grid gap-x-8 gap-y-5 pt-5 sm:grid-cols-2">
            {report.sections.map((s) => (
              <section key={s.key}>
                <h3 className="font-semibold">{headings[s.key]}</h3>
                {s.key === "blockers" && (
                  <p className="text-xs text-muted-foreground">
                    Inferred risks to confirm with the team
                  </p>
                )}
                <ul className="mt-2 space-y-1 text-sm">
                  {s.lines.length ? (
                    s.lines.map((line, index) => (
                      <li key={index} className="break-words">
                        {line}
                      </li>
                    ))
                  ) : (
                    <li className="text-muted-foreground">
                      No supported items identified.
                    </li>
                  )}
                </ul>
              </section>
            ))}
          </div>
        </article>
      ) : (
        <div className="flex flex-col items-center gap-4 rounded-xl border bg-card p-5 sm:flex-row">
          <Image
            src="/illustrations/summary.webp"
            alt=""
            width={960}
            height={640}
            sizes="(max-width: 640px) 200px, 160px"
            className="h-auto w-40 shrink-0 rounded-lg dark:brightness-90"
          />
          <p className="text-sm text-muted-foreground">
            {!facts.total
              ? "No active tasks to summarize."
              : "No AI summary has been generated yet."}
          </p>
        </div>
      )}
      <section className={panel}>
        <h2 className="text-lg font-semibold">Standard project overview</h2>
        <p className="text-sm text-muted-foreground">
          Live board facts · {data.today} UTC
        </p>
        <dl className="my-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
          {metrics.map(([label, value]) => (
            <div
              key={label}
              className="border-l-2 border-primary/35 bg-muted/60 px-3 py-2"
            >
              <dt className="text-xs text-muted-foreground">{label}</dt>
              <dd className="mt-1 text-lg font-semibold tabular-nums">
                {value}
              </dd>
            </div>
          ))}
        </dl>
        <div className="grid gap-5 sm:grid-cols-2">
          <section>
            <h3 className="font-medium">Upcoming deadlines</h3>
            <p className="text-xs text-muted-foreground">
              Next eight due within 14 days
            </p>
            <ul className="mt-2 space-y-1 text-sm">
              {facts.deadlines.length ? (
                facts.deadlines.map((d, i) => (
                  <li key={i}>
                    {d.date} · {d.title}
                  </li>
                ))
              ) : (
                <li>No upcoming deadlines.</li>
              )}
            </ul>
          </section>
          <section>
            <h3 className="font-medium">Open assignments per member</h3>
            <ul className="mt-2 max-h-56 space-y-1 overflow-auto text-sm">
              {facts.workload.map((m, i) => (
                <li key={i}>
                  {m.name} · {m.count}
                </li>
              ))}
            </ul>
          </section>
        </div>
      </section>
      {data.history.length > 0 && (
        <nav aria-label="Saved summaries" className={panel}>
          <h2 className="font-semibold">Recent summaries</h2>
          <ul className="mt-2 grid gap-2 text-sm">
            {data.history.map((h) => (
              <li key={h.id}>
                <Link
                  className="underline"
                  href={path + "?report=" + encodeURIComponent(h.id)}
                >
                  {stamp(h.createdAt)}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      )}
    </div>
  );
}
