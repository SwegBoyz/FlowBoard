"use client";
import { useActionState, useId, useState } from "react";
import {
  CheckCheck,
  ChevronDown,
  ChevronRight,
  Ellipsis,
  Plus,
} from "lucide-react";
import { CardPreview, AddCard } from "@/features/cards/card-ui";
import { DragBoard, Item, Marker } from "@/features/movement/drag";
import { BoardTools } from "@/features/productivity/board-tools";
import { Button } from "@/components/ui/button";
import { listAction } from "./actions";
import type { boardDetail } from "@/server/db/board-management";
type Lane = NonNullable<
  Awaited<ReturnType<typeof boardDetail>>
>["board"]["lists"][number];
const field = "w-full rounded-md border bg-background px-3 py-2 text-sm";
const actionStyle =
  "rounded px-2 py-1.5 text-left text-sm hover:bg-accent disabled:opacity-40";
function Fields({ board, id }: { board: string; id?: string }) {
  return (
    <>
      <input type="hidden" name="boardId" value={board} />
      {id && <input type="hidden" name="listId" value={id} />}
    </>
  );
}
function Feedback({ pending, error }: { pending: boolean; error: string }) {
  return (
    <>
      {pending && (
        <p role="status" className="text-xs text-muted-foreground">
          Saving…
        </p>
      )}
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </>
  );
}
function LaneView({
  board,
  list,
  editable,
  first,
  last,
}: {
  board: string;
  list: Lane;
  editable: boolean;
  first: boolean;
  last: boolean;
}) {
  const [error, action, pending] = useActionState(listAction, "");
  const heading = useId();
  const [limit, setLimit] = useState(30),
    [archiveLimit, setArchiveLimit] = useState(30);
  const visibleCards = list.cards.filter((c) => !c.archivedAt);
  const archivedCards = list.cards.filter((c) => c.archivedAt);
  const nextCard = visibleCards[limit]?.id ?? null;
  const archived = !!list.archivedAt;
  const collapsed = editable && list.isCollapsed;
  return (
    <section
      aria-labelledby={heading}
      data-next-card={nextCard ?? undefined}
      className={
        archived
          ? "my-2 rounded-lg border bg-card p-3"
          : `shrink-0 self-start rounded-lg border bg-muted/80 p-3 ${collapsed ? "w-52" : "w-[min(80vw,18rem)]"}`
      }
    >
      <header
        className={
          "flex items-start gap-2 " + (editable && !archived ? "pr-5" : "")
        }
      >
        <div className="min-w-0 flex-1">
          <h2
            id={heading}
            className="break-words text-sm font-semibold tracking-tight"
          >
            {list.title}
          </h2>
          <p className="mt-1 text-xs text-muted-foreground">
            {visibleCards.length} {visibleCards.length === 1 ? "card" : "cards"}
            {collapsed && !archived ? " · Collapsed" : ""}
          </p>
        </div>
        {list.completesCards && (
          <span
            title="Cards in this list count as complete"
            role="img"
            aria-label="Completed list"
          >
            <CheckCheck className="size-4 text-primary" />
          </span>
        )}
        {editable && !archived && (
          <form action={action}>
            <Fields board={board} id={list.id} />
            <button
              disabled={pending}
              className={actionStyle}
              aria-label={list.isCollapsed ? "Expand list" : "Collapse list"}
              aria-expanded={!list.isCollapsed}
              name="operation"
              value={list.isCollapsed ? "expand" : "collapse"}
            >
              {list.isCollapsed ? (
                <ChevronRight size={16} />
              ) : (
                <ChevronDown size={16} />
              )}
            </button>
          </form>
        )}
      </header>
      {editable && (
        <details className="mt-2">
          <summary className="flex w-fit cursor-pointer items-center gap-1 rounded text-xs text-muted-foreground hover:text-foreground">
            <Ellipsis size={16} /> List options
          </summary>
          <div className="my-2 grid gap-2 rounded-md border bg-card p-2">
            {archived ? (
              <>
                <form action={action}>
                  <Fields board={board} id={list.id} />
                  <button
                    disabled={pending}
                    className={actionStyle}
                    name="operation"
                    value="restore"
                  >
                    Restore list
                  </button>
                </form>
                <details>
                  <summary className="cursor-pointer px-2 text-sm text-destructive">
                    Delete permanently
                  </summary>
                  <form action={action} className="grid gap-2 p-2">
                    <Fields board={board} id={list.id} />
                    <label className="text-xs">
                      <input
                        type="checkbox"
                        required
                        name="confirm"
                        value="yes"
                      />{" "}
                      Delete this list and all its cards permanently.
                    </label>
                    <button
                      disabled={pending}
                      className={actionStyle}
                      name="operation"
                      value="delete"
                    >
                      Confirm deletion
                    </button>
                  </form>
                </details>
              </>
            ) : (
              <>
                <form action={action} className="grid gap-1">
                  <Fields board={board} id={list.id} />
                  <label className="text-xs">
                    List name
                    <input
                      className={field}
                      name="title"
                      defaultValue={list.title}
                      required
                      maxLength={120}
                    />
                  </label>
                  <button
                    disabled={pending}
                    className={actionStyle}
                    name="operation"
                    value="rename"
                  >
                    Save name
                  </button>
                </form>
                <form action={action} className="grid">
                  <Fields board={board} id={list.id} />
                  <button
                    disabled={first || pending}
                    className={actionStyle}
                    name="operation"
                    value="left"
                  >
                    Move left
                  </button>
                  <button
                    disabled={last || pending}
                    className={actionStyle}
                    name="operation"
                    value="right"
                  >
                    Move right
                  </button>
                  <button
                    disabled={pending}
                    className={actionStyle}
                    name="operation"
                    value={list.completesCards ? "uncomplete" : "complete"}
                  >
                    {list.completesCards
                      ? "Clear completed-list designation"
                      : "Mark as completed list"}
                  </button>
                  {!list.completesCards && (
                    <button
                      disabled={pending}
                      className={actionStyle}
                      name="operation"
                      value={list.tracksProgress ? "unprogress" : "progress"}
                    >
                      {list.tracksProgress
                        ? "Clear in-progress designation"
                        : "Count list as in progress"}
                    </button>
                  )}
                  <button
                    disabled={pending}
                    className={actionStyle}
                    name="operation"
                    value="duplicate"
                  >
                    Duplicate list
                  </button>
                  <button
                    disabled={pending}
                    className={actionStyle}
                    name="operation"
                    value="archive"
                  >
                    Archive list
                  </button>
                </form>
              </>
            )}
          </div>
        </details>
      )}
      <Feedback pending={pending} error={error} />
      {!archived && !collapsed && (
        <div className="mt-3 grid gap-2">
          {visibleCards.length ? (
            visibleCards.slice(0, limit).map((card) => {
              const preview = (
                <CardPreview
                  key={card.id}
                  card={card}
                  boardId={board}
                  listId={list.id}
                  completeList={list.completesCards}
                />
              );
              return editable ? (
                <Item
                  key={card.id}
                  source={{
                    kind: "card",
                    id: card.id,
                    lane: list.id,
                    title: card.title,
                  }}
                >
                  <Marker kind="card" lane={list.id} before={card.id} />
                  {preview}
                </Item>
              ) : (
                preview
              );
            })
          ) : (
            <p className="rounded-md border border-dashed p-4 text-center text-xs text-muted-foreground">
              No cards
            </p>
          )}
        </div>
      )}
      {!archived && !collapsed && nextCard && (
        <Button variant="ghost" onClick={() => setLimit((n) => n + 30)}>
          Show more cards ({visibleCards.length - limit} remaining)
        </Button>
      )}
      {!archived && !collapsed && editable && (
        <div className="relative">
          <Marker kind="card" lane={list.id} before={nextCard} />
          <AddCard boardId={board} listId={list.id} />
        </div>
      )}
      {!archived && !collapsed && archivedCards.length > 0 && (
        <details className="mt-3">
          <summary className="cursor-pointer text-xs">
            Archived cards ({archivedCards.length})
          </summary>
          {archivedCards.slice(0, archiveLimit).map((card) => (
            <CardPreview
              key={card.id}
              card={card}
              boardId={board}
              listId={list.id}
              completeList={list.completesCards}
            />
          ))}
          {archivedCards.length > archiveLimit && (
            <Button
              variant="ghost"
              onClick={() => setArchiveLimit((n) => n + 30)}
            >
              Show more archived cards
            </Button>
          )}
        </details>
      )}
    </section>
  );
}
export function Kanban({
  board,
  version,
  lists,
  editable,
}: {
  board: string;
  lists: Lane[];
  version: number;
  editable: boolean;
}) {
  const [error, action, pending] = useActionState(listAction, "");
  const archived = lists.filter((l) => l.archivedAt);
  return (
    <BoardTools board={board} lists={lists} editable={editable}>
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <h2 className="text-lg font-semibold">Lists</h2>
        {editable && (
          <details>
            <summary className="flex cursor-pointer items-center gap-2 rounded-md border bg-card px-3 py-2 text-sm font-medium hover:bg-accent">
              <Plus size={16} />
              Add list
            </summary>
            <form
              action={action}
              className="mt-2 grid gap-2 rounded-lg border bg-card p-3"
            >
              <Fields board={board} />
              <label className="text-xs">
                List name
                <input
                  name="title"
                  maxLength={120}
                  required
                  className={field}
                />
              </label>
              <Button
                disabled={pending}
                type="submit"
                name="operation"
                value="create"
              >
                Create list
              </Button>
              <Feedback pending={pending} error={error} />
            </form>
          </details>
        )}
      </div>
      <DragBoard board={board} lists={lists} version={version}>
        {(ordered) => {
          const active = ordered.filter((l) => !l.archivedAt);
          return active.length ? (
            <div
              role="region"
              aria-label="Kanban lists"
              tabIndex={0}
              className="flex max-w-full gap-3 overflow-x-auto overscroll-x-contain pb-5 focus-visible:outline-offset-0 sm:gap-4"
            >
              {active.map((l, i) => {
                const lane = (
                  <LaneView
                    key={l.id}
                    board={board}
                    list={l}
                    editable={editable}
                    first={i === 0}
                    last={i === active.length - 1}
                  />
                );
                return editable ? (
                  <Item
                    key={l.id}
                    source={{
                      kind: "list",
                      id: l.id,
                      lane: l.id,
                      title: l.title,
                    }}
                  >
                    <Marker kind="list" lane="" before={l.id} />
                    {lane}
                  </Item>
                ) : (
                  lane
                );
              })}
              {editable && (
                <div className="relative w-1 shrink-0">
                  <Marker kind="list" lane="" before={null} />
                </div>
              )}
            </div>
          ) : (
            <p className="rounded-xl border border-dashed p-8 text-center text-sm text-muted-foreground">
              {editable
                ? "Add a list to organize this board."
                : "No active lists."}
            </p>
          );
        }}
      </DragBoard>
      {archived.length > 0 && (
        <details className="mt-6 max-w-lg">
          <summary className="cursor-pointer text-sm font-medium">
            Archived lists ({archived.length})
          </summary>
          {archived.map((l) => (
            <LaneView
              key={l.id}
              board={board}
              list={l}
              editable={editable}
              first
              last
            />
          ))}
        </details>
      )}
    </BoardTools>
  );
}
