import { BoardSync } from "@/features/activity/board-sync";
import Link from "next/link";
import { auth } from "@/auth";
import { redirect, notFound } from "next/navigation";
import { roster } from "@/server/services/membership";
import { PermissionError } from "@/server/services/permission";
import { MemberPanel } from "@/features/membership/panel";
export default async function MembersPage({
  params,
}: {
  params: Promise<{ boardId: string }>;
}) {
  const actor = (await auth())?.user?.id;
  if (!actor) redirect("/login");
  const { boardId } = await params;
  const data = await roster(actor, boardId).catch((e) => {
    if (e instanceof PermissionError) notFound();
    throw e;
  });
  return (
    <section className="mx-auto max-w-4xl p-5 sm:p-9">
      <Link
        className="text-sm text-muted-foreground hover:underline"
        href={"/boards/" + boardId}
      >
        ← Back to board
      </Link>
      <h1 className="page-heading my-6">Board members</h1>
      <BoardSync boardId={boardId} version={data.version} />
      <MemberPanel actor={actor} boardId={boardId} data={data} />
    </section>
  );
}
