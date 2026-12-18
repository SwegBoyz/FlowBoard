import Image from "next/image";
import { BoardSync } from "@/features/activity/board-sync";
import { can } from "@/features/membership/permissions";
import { CardPanel } from "@/features/cards/card-ui";
import { readCard } from "@/server/services/cards";
import { Kanban } from "@/features/lists/kanban";
import { auth } from "@/auth";
import { notFound, redirect } from "next/navigation";
import Link from "next/link";
import { boardDetail } from "@/server/db/board-management";
import { BoardControls, Visit } from "@/features/boards/controls";
export default async function BoardPage({
  params,
  searchParams,
}: {
  searchParams: Promise<{ card?: string; list?: string }>;
  params: Promise<{ boardId: string }>;
}) {
  const user = (await auth())?.user?.id;
  if (!user) redirect("/login");
  const { boardId } = await params;
  const result = await boardDetail(boardId, user);
  if (!result) notFound();
  const query = await searchParams;
  const card =
    typeof query.card === "string" && typeof query.list === "string"
      ? await readCard(user, boardId, query.list, query.card)
      : null;
  if (query.card && !card) notFound();
  const { role, board, preference } = result;
  const { id, title, description, archivedAt } = board;
  return (
    <div className="p-5 sm:p-9">
      <BoardSync boardId={boardId} version={board.version} />
      <Visit id={id} />
      <div
        aria-hidden="true"
        className="relative mb-5 h-16 overflow-hidden rounded-lg border sm:h-20"
      >
        <Image
          src="/illustrations/board-cover.webp"
          alt=""
          fill
          sizes="(max-width: 768px) 100vw, 1200px"
          className="object-cover dark:brightness-75"
        />
      </div>
      <Link className="text-sm text-muted-foreground hover:underline" href="/">
        ← Project boards
      </Link>
      <header className="my-5 flex flex-col gap-4 xl:flex-row xl:items-start xl:justify-between">
        <div>
          <h1 className="break-words page-heading">{title}</h1>
          {description && (
            <p className="mt-2 whitespace-pre-wrap break-words text-sm text-muted-foreground">
              {description}
            </p>
          )}
          {archivedAt && (
            <p className="mt-2 text-sm font-medium">Archived board</p>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2 xl:justify-end">
          <Link
            href={"/boards/" + encodeURIComponent(id) + "/members"}
            className="rounded-md border bg-card px-3 py-2 text-sm font-medium"
          >
            Members
          </Link>
          <Link
            href={"/boards/" + encodeURIComponent(id) + "/activity"}
            className="rounded-md border bg-card px-3 py-2 text-sm font-medium"
          >
            Activity
          </Link>
          <Link
            href={"/boards/" + encodeURIComponent(id) + "/analytics"}
            className="rounded-md border bg-card px-3 py-2 text-sm font-medium"
          >
            Analytics
          </Link>
          <Link
            href={"/boards/" + encodeURIComponent(id) + "/summary"}
            className="rounded-md border bg-card px-3 py-2 text-sm font-medium"
          >
            AI Summary
          </Link>
          <BoardControls
            board={{ id, title, description, archivedAt }}
            owner={can(role, "settings")}
            starred={!!preference?.isStarred}
          />
        </div>
      </header>
      {card && (
        <CardPanel
          actor={user}
          key={card.id}
          card={card}
          editable={can(role, "cards") && !archivedAt}
        />
      )}
      <Kanban
        version={board.version}
        board={id}
        lists={board.lists}
        editable={can(role, "cards") && !archivedAt}
      />
    </div>
  );
}
