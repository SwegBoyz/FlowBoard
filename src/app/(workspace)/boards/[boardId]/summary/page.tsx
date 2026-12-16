import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { auth } from "@/auth";
import { BoardSync } from "@/features/activity/board-sync";
import { SummaryPanel } from "@/features/summary/panel";
import { summaryPage } from "@/server/summary/service";
import { PermissionError } from "@/server/services/permission";
export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ boardId: string }>;
  searchParams: Promise<{ report?: string }>;
}) {
  const actor = (await auth())?.user?.id;
  if (!actor) redirect("/login");
  const { boardId } = await params,
    { report } = await searchParams;
  if (report && (typeof report !== "string" || report.length > 255)) notFound();
  const data = await summaryPage(actor, boardId, report).catch((e) => {
    if (e instanceof PermissionError) notFound();
    throw e;
  });
  if (report && !data.summary) notFound();
  return (
    <section className="mx-auto max-w-5xl p-5 sm:p-9">
      <BoardSync
        boardId={boardId}
        version={data.board.version}
        day={data.today}
      />
      <Link
        className="text-sm text-muted-foreground hover:underline"
        href={"/boards/" + encodeURIComponent(boardId)}
      >
        ← {data.board.title}
      </Link>
      <h1 className="mb-6 mt-4 text-2xl font-semibold tracking-tight">
        Board summary
      </h1>
      <SummaryPanel boardId={boardId} data={data} />
    </section>
  );
}
