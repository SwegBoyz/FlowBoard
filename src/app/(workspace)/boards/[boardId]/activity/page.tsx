import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { History } from "lucide-react";
import { auth } from "@/auth";
import { MemberAvatar } from "@/components/ui/member-avatar";
import { activityPage } from "@/server/services/activity";
import { PermissionError } from "@/server/services/permission";
import { BoardSync } from "@/features/activity/board-sync";
const date = new Intl.DateTimeFormat("en", {
  year: "numeric",
  month: "short",
  day: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "UTC",
  timeZoneName: "short",
});
export default async function Activity({
  params,
  searchParams,
}: {
  params: Promise<{ boardId: string }>;
  searchParams: Promise<{ before?: string }>;
}) {
  const actor = (await auth())?.user?.id;
  if (!actor) redirect("/login");
  const { boardId } = await params,
    { before } = await searchParams;
  const feed = await activityPage(actor, boardId, before).catch((e) => {
    if (e instanceof PermissionError) notFound();
    throw e;
  });
  const path = "/boards/" + encodeURIComponent(boardId);
  return (
    <section className="mx-auto max-w-3xl p-5 sm:p-9">
      <BoardSync boardId={boardId} version={feed.board.version} />
      <Link
        href={path}
        className="text-sm text-muted-foreground hover:underline"
      >
        ← {feed.board.title}
      </Link>
      <h1 className="my-6 flex items-center gap-3 text-2xl font-semibold">
        <History className="size-5 text-primary" />
        Board activity
      </h1>
      {feed.items.length ? (
        <ol className="rounded-xl border bg-card px-5">
          {feed.items.map((row) => (
            <li
              key={row.id}
              className="relative flex items-start gap-4 border-b py-4 last:border-b-0"
            >
              <MemberAvatar person={row.actor} />
              <div className="min-w-0">
                <p className="break-words text-sm leading-6">
                  <strong>
                    {row.actor
                      ? row.actor.name || "Board member"
                      : "Former member"}
                  </strong>{" "}
                  {row.description}.
                </p>
                <time
                  dateTime={row.createdAt.toISOString()}
                  className="text-xs text-muted-foreground"
                >
                  {date.format(row.createdAt)}
                </time>
              </div>
            </li>
          ))}
        </ol>
      ) : (
        <p className="rounded-xl border border-dashed p-6 text-sm text-muted-foreground">
          {before
            ? "No older activity on this page."
            : "New board activity will appear here."}
        </p>
      )}
      <nav
        aria-label="Activity pages"
        className="mt-4 flex justify-between text-sm font-medium"
      >
        {before && <Link href={path + "/activity"}>Most recent activity</Link>}
        {feed.next && (
          <Link
            className="ml-auto"
            href={path + "/activity?before=" + encodeURIComponent(feed.next)}
          >
            Older activity →
          </Link>
        )}
      </nav>
    </section>
  );
}
