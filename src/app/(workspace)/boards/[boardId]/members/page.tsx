import Image from "next/image";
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
      <div className="my-6 flex items-center justify-between gap-5">
        <h1 className="page-heading">Board members</h1>
        {data.members.length === 1 && (
          <Image
            src="/illustrations/collaboration.webp"
            alt=""
            width={640}
            height={480}
            sizes="(max-width: 640px) 96px, 160px"
            className="h-auto w-24 rounded-lg sm:w-40 dark:brightness-90"
          />
        )}
      </div>
      <BoardSync boardId={boardId} version={data.version} />
      <MemberPanel actor={actor} boardId={boardId} data={data} />
    </section>
  );
}
