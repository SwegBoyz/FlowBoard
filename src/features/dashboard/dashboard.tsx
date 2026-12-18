"use client";
import Image from "next/image";
import { can } from "@/features/membership/permissions";
import Link from "next/link";
import { Columns3, Search } from "lucide-react";
import { useState } from "react";
import type { dashboardBoards } from "@/server/db/board-management";
import { BoardControls, CreateBoardButton } from "@/features/boards/controls";
const filters = [
  "All boards",
  "Owned",
  "Shared",
  "Recent",
  "Starred",
  "Archived",
] as const;
export function Dashboard({
  boards,
}: {
  boards: Awaited<ReturnType<typeof dashboardBoards>>;
}) {
  const [filter, setFilter] = useState<(typeof filters)[number]>("All boards");
  const [query, setQuery] = useState("");
  const visible = boards.filter(({ board, role, preference }) => {
    if (Boolean(board.archivedAt) !== (filter === "Archived")) return false;
    if (
      (filter === "Owned" && role !== "OWNER") ||
      (filter === "Shared" && role === "OWNER") ||
      (filter === "Starred" && !preference?.isStarred) ||
      (filter === "Recent" && !preference?.lastViewedAt)
    )
      return false;
    return [board.title, board.description]
      .join(" ")
      .toLowerCase()
      .includes(query.trim().toLowerCase());
  });
  if (filter === "Recent")
    visible.sort(
      (a, b) =>
        Number(b.preference?.lastViewedAt) - Number(a.preference?.lastViewedAt),
    );
  return (
    <div className="mx-auto max-w-7xl px-5 py-8 sm:px-9 lg:px-12">
      <header className="mb-8 flex flex-wrap items-center justify-between gap-4">
        <h1 className="page-heading">Project boards</h1>
        <CreateBoardButton />
      </header>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4 border-b pb-4">
        <div className="flex max-w-full gap-1 overflow-x-auto pb-1">
          {filters.map((f) => (
            <button
              key={f}
              onClick={() => setFilter(f)}
              aria-pressed={filter === f}
              className={`shrink-0 rounded-md px-3 py-2 text-sm font-medium ${filter === f ? "bg-accent text-accent-foreground" : "text-muted-foreground hover:bg-muted"}`}
            >
              {f}
            </button>
          ))}
        </div>
        <label className="flex items-center gap-2 rounded-md border bg-card px-3 py-2">
          <Search size={16} />
          <input
            aria-label="Search boards"
            type="search"
            placeholder="Search boards"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="min-w-0 bg-transparent text-sm"
          />
        </label>
      </div>
      {visible.length ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {visible.map(({ board, role, preference }) => (
            <article key={board.id} className="board-tile">
              <div className="flex items-center justify-between">
                <Columns3 className="size-9 rounded-lg bg-accent p-2 text-accent-foreground" />
                <BoardControls
                  board={board}
                  owner={can(role, "settings")}
                  starred={!!preference?.isStarred}
                />
              </div>
              <Link
                prefetch={false}
                className="mt-5 break-words text-lg font-semibold hover:underline"
                href={"/boards/" + board.id}
              >
                {board.title}
              </Link>
              {board.description && (
                <p className="mt-1 line-clamp-2 break-words text-sm text-muted-foreground">
                  {board.description}
                </p>
              )}
              <span className="mt-5 border-t pt-3 text-xs font-medium capitalize text-muted-foreground">
                {role.toLowerCase()}
              </span>
            </article>
          ))}
        </div>
      ) : (
        <div className="grid min-h-56 place-content-center rounded-xl border border-dashed bg-card px-5 py-8 text-center">
          {!query && filter === "All boards" && (
            <Image
              src="/illustrations/empty-board.webp"
              alt=""
              width={480}
              height={480}
              sizes="160px"
              className="mx-auto mb-5 size-40 rounded-xl object-cover dark:brightness-90"
            />
          )}
          <h2 className="font-semibold">
            {query
              ? "No matching boards"
              : filter === "All boards"
                ? "No active boards"
                : "No " + filter.toLowerCase() + " boards"}
          </h2>
          <p className="mt-2 text-sm text-muted-foreground">
            {query
              ? "Try a different search."
              : filter === "All boards"
                ? "Create a board to start organizing your project."
                : filter === "Recent"
                  ? "Boards appear here after you open them."
                  : filter === "Starred"
                    ? "Use the star on a board to save it here."
                    : ""}
          </p>
        </div>
      )}
    </div>
  );
}
