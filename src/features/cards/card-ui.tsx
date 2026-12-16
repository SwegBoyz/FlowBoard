"use client";
import { submitCardForm } from "@/features/productivity/submit";
import { MemberAvatar } from "@/components/ui/member-avatar";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useActionState, useEffect, useRef } from "react";
import {
  CalendarDays,
  CheckCheck,
  ListChecks,
  MessageSquare,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { cardAction } from "./actions";
import type { boardDetail } from "@/server/db/board-management";
import type { readCard } from "@/server/services/cards";
type Preview = NonNullable<
  Awaited<ReturnType<typeof boardDetail>>
>["board"]["lists"][number]["cards"][number];
type Detail = NonNullable<Awaited<ReturnType<typeof readCard>>>;
type Location = { boardId: string; listId: string; cardId?: string };
const field =
  "mt-1 block w-full rounded-md border bg-background px-3 py-2 text-sm";
const section = "grid gap-3 border-t py-5";
const day = (date: Date | null) => date?.toISOString().slice(0, 10) ?? "";
function CardForm({
  location,
  op,
  children,
  label,
}: {
  location: Location;
  op: string;
  children?: React.ReactNode;
  label: string;
}) {
  const [error, action, pending] = useActionState(cardAction, "");
  return (
    <form
      onKeyDown={
        ["create", "edit", "comment", "item"].includes(op)
          ? submitCardForm
          : undefined
      }
      action={action}
      className="grid gap-2 text-sm"
    >
      {Object.entries(location).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
      <input type="hidden" name="op" value={op} />
      {children}
      <Button
        type="submit"
        disabled={pending}
        className="w-fit"
        variant={op === "edit" || op === "create" ? "default" : "ghost"}
      >
        {pending ? "Saving…" : label}
      </Button>
      {error && (
        <p role="alert" className="text-destructive">
          {error}
        </p>
      )}
    </form>
  );
}
export function AddCard({ boardId, listId }: Location) {
  return (
    <details className="mt-3">
      <summary className="cursor-pointer rounded px-1 py-1 text-sm font-medium text-muted-foreground">
        Add card
      </summary>
      <CardForm location={{ boardId, listId }} op="create" label="Create card">
        <label>
          Title
          <input className={field} required maxLength={200} name="title" />
        </label>
      </CardForm>
    </details>
  );
}
export function CardPreview({
  card,
  boardId,
  listId,
  completeList,
}: {
  card: Preview;
  boardId: string;
  listId: string;
  completeList: boolean;
}) {
  const complete = Boolean(card.completedAt) || completeList;
  const overdue =
    card.dueAt &&
    !complete &&
    !card.archivedAt &&
    day(card.dueAt) < day(new Date());
  const done = card.checklistDone;
  return (
    <Link
      prefetch={false}
      href={`/boards/${encodeURIComponent(boardId)}?list=${encodeURIComponent(listId)}&card=${encodeURIComponent(card.id)}`}
      scroll={false}
      className="block rounded-md border bg-card p-3 text-sm shadow-xs transition-[border-color,box-shadow] hover:border-primary/50 hover:shadow-sm"
    >
      {card.labels.length > 0 && (
        <div className="mb-2 flex flex-wrap gap-1">
          {card.labels.map(({ label }) => (
            <span
              key={label.id}
              className="rounded border px-1.5 text-xs"
              style={{ borderLeft: `4px solid ${label.color}` }}
            >
              {label.name}
            </span>
          ))}
        </div>
      )}
      <p className="break-words font-medium">{card.title}</p>
      <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
        <span
          className={
            card.priority === "URGENT"
              ? "font-semibold capitalize text-destructive"
              : card.priority === "HIGH"
                ? "font-semibold capitalize text-primary"
                : "capitalize"
          }
        >
          {card.priority.toLowerCase()} priority
        </span>
        {complete && <CheckCheck role="img" aria-label="Complete" size={15} />}
        {card.dueAt && (
          <span
            className={
              overdue
                ? "flex items-center gap-1 text-destructive"
                : "flex items-center gap-1"
            }
          >
            <CalendarDays size={13} />
            {overdue ? "Overdue · " : ""}
            {day(card.dueAt)}
          </span>
        )}
        <span
          role="img"
          aria-label={`Checklist ${done} of ${card.checklistTotal}`}
          className="flex items-center gap-1"
        >
          <ListChecks size={14} />
          {done}/{card.checklistTotal}
        </span>
        <span
          role="img"
          aria-label={`${card._count.comments} comments`}
          className="flex items-center gap-1"
        >
          <MessageSquare size={13} />
          {card._count.comments}
        </span>
      </div>
      {card.assignments.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-1">
          {card.assignments.slice(0, 4).map(({ member: { user } }) => (
            <MemberAvatar key={user.id} person={user} small />
          ))}
          {card.assignments.length > 4 && (
            <span className="text-xs">+{card.assignments.length - 4}</span>
          )}
        </div>
      )}
    </Link>
  );
}
export function CardPanel({
  card,
  actor,
  editable,
}: {
  card: Detail;
  actor: string;
  editable: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null),
    router = useRouter();
  useEffect(() => {
    ref.current?.showModal();
  }, []);
  const location = {
    boardId: card.boardId,
    listId: card.listId,
    cardId: card.id,
  };
  const writable = editable && !card.archivedAt && !card.list.archivedAt;
  const members = card.list.board.members.map((m) => m.user);
  const assigned = new Set(card.assignments.map((a) => a.userId));
  const attached = new Set(card.labels.map((l) => l.labelId));
  const labels = card.list.board.labels;
  const close = () =>
    router.replace("/boards/" + encodeURIComponent(card.boardId), {
      scroll: false,
    });
  const form = (op: string, label: string, children?: React.ReactNode) => (
    <CardForm location={location} op={op} label={label}>
      {children}
    </CardForm>
  );
  return (
    <dialog
      ref={ref}
      aria-labelledby="card-title"
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      className="fixed inset-y-0 right-0 left-auto m-0 h-dvh max-h-dvh w-full max-w-xl overflow-y-auto border-l bg-card px-5 py-4 text-foreground shadow-xl backdrop:bg-black/40 sm:p-8"
    >
      <header className="sticky -top-4 z-10 flex items-start justify-between gap-4 border-b bg-card pb-3 pt-2 sm:-top-8">
        <div>
          <span className="text-xs text-muted-foreground">
            {card.archivedAt
              ? "Archived card"
              : card.completedAt || card.list.completesCards
                ? "Completed card"
                : "Task card"}
          </span>
          <h2
            id="card-title"
            className="mt-1 break-words text-2xl font-semibold"
          >
            {card.title}
          </h2>
        </div>
        <Button
          variant="ghost"
          size="icon"
          aria-label="Close card"
          onClick={close}
        >
          <X />
        </Button>
      </header>
      <p className="my-4 whitespace-pre-wrap break-words text-sm">
        {card.description || "No description"}
      </p>
      <dl className="mb-4 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-xs">
        <dt>Priority</dt>
        <dd
          className={
            card.priority === "URGENT"
              ? "font-semibold capitalize text-destructive"
              : card.priority === "HIGH"
                ? "font-semibold capitalize text-primary"
                : "capitalize"
          }
        >
          {card.priority.toLowerCase()}
        </dd>
        <dt>Schedule</dt>
        <dd>
          Start {day(card.startsAt) || "—"} · Due {day(card.dueAt) || "—"}
        </dd>
        <dt>Creator</dt>
        <dd>{card.createdBy?.name || card.createdBy?.email || "Unknown"}</dd>
        <dt>Created</dt>
        <dd>{card.createdAt.toISOString()}</dd>
        <dt>Updated</dt>
        <dd>{card.updatedAt.toISOString()}</dd>
      </dl>
      {writable && (
        <details className={section}>
          <summary className="cursor-pointer font-medium">Edit card</summary>
          {form(
            "edit",
            "Save card",
            <>
              <label>
                Title
                <input
                  className={field}
                  name="title"
                  required
                  maxLength={200}
                  defaultValue={card.title}
                />
              </label>
              <label>
                Description
                <textarea
                  className={field}
                  name="description"
                  rows={4}
                  maxLength={20000}
                  defaultValue={card.description ?? ""}
                />
              </label>
              <label>
                Priority
                <select
                  className={field}
                  name="priority"
                  defaultValue={card.priority}
                >
                  {["URGENT", "HIGH", "MEDIUM", "LOW", "NONE"].map((p) => (
                    <option key={p} value={p}>
                      {p[0] + p.slice(1).toLowerCase()}
                    </option>
                  ))}
                </select>
              </label>
              <div className="grid grid-cols-2 gap-3">
                <label>
                  Start date
                  <input
                    className={field}
                    name="startsAt"
                    type="date"
                    defaultValue={day(card.startsAt)}
                  />
                </label>
                <label>
                  Due date
                  <input
                    className={field}
                    name="dueAt"
                    type="date"
                    defaultValue={day(card.dueAt)}
                  />
                </label>
              </div>
              <label>
                <input
                  type="checkbox"
                  name="completed"
                  defaultChecked={!!card.completedAt}
                />{" "}
                Mark card complete
              </label>
              {card.list.completesCards && (
                <small>This list also marks its cards complete.</small>
              )}
            </>,
          )}
        </details>
      )}
      <section className={section}>
        <h3 className="font-semibold">Assignees</h3>
        {writable &&
          !assigned.has(actor) &&
          form(
            "assign",
            "Assign to me",
            <input type="hidden" name="target" value={actor} />,
          )}
        {!assigned.size && <small>Unassigned</small>}
        {members
          .filter((m) => assigned.has(m.id))
          .map((m) => (
            <div
              key={m.id}
              className="flex items-center justify-between text-sm"
            >
              <span className="flex items-center gap-2">
                <MemberAvatar person={m} small />
                {m.name || m.email || "Member"}
              </span>
              {writable &&
                form(
                  "unassign",
                  "Unassign",
                  <input type="hidden" name="target" value={m.id} />,
                )}
            </div>
          ))}
        {writable &&
          members.length > assigned.size &&
          form(
            "assign",
            "Assign member",
            <select className={field} aria-label="Board member" name="target">
              {members
                .filter((m) => !assigned.has(m.id))
                .map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name || m.email || "Member"}
                  </option>
                ))}
            </select>,
          )}
      </section>
      <section className={section}>
        <h3 className="font-semibold">Labels</h3>
        {labels
          .filter((l) => attached.has(l.id))
          .map((l) => (
            <div className="flex items-center justify-between" key={l.id}>
              <span
                style={{ borderLeft: `4px solid ${l.color}` }}
                className="pl-2 text-sm"
              >
                {l.name}
              </span>
              {writable &&
                form(
                  "unlabel",
                  "Remove label",
                  <input type="hidden" name="target" value={l.id} />,
                )}
            </div>
          ))}
        {writable &&
          labels.length > attached.size &&
          form(
            "label",
            "Apply label",
            <select className={field} name="target" aria-label="Board label">
              {labels
                .filter((l) => !attached.has(l.id))
                .map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.name}
                  </option>
                ))}
            </select>,
          )}
        {writable && (
          <details>
            <summary className="cursor-pointer text-sm">New label</summary>
            {form(
              "newLabel",
              "Create and apply label",
              <>
                <input
                  className={field}
                  aria-label="Label name"
                  name="name"
                  required
                  maxLength={60}
                />
                <input
                  type="color"
                  name="color"
                  aria-label="Label color"
                  defaultValue="#5146bd"
                />
              </>,
            )}
          </details>
        )}
      </section>
      <section className={section}>
        <h3 className="font-semibold">Checklist</h3>
        {card.checklistItems.map((i) => (
          <div key={i.id} className="flex items-center justify-between gap-2">
            <span
              className={
                i.completedAt
                  ? "break-words text-sm line-through"
                  : "break-words text-sm"
              }
            >
              {i.title}
            </span>
            {writable &&
              form(
                i.completedAt ? "uncheck" : "check",
                i.completedAt ? "Reopen" : "Complete",
                <input type="hidden" name="target" value={i.id} />,
              )}
          </div>
        ))}
        {writable &&
          form(
            "item",
            "Add checklist item",
            <input
              name="title"
              className={field}
              required
              maxLength={200}
              aria-label="Checklist item"
            />,
          )}
      </section>
      <section className={section}>
        <h3 className="font-semibold">
          Comments{" "}
          <span className="text-muted-foreground">{card.comments.length}</span>
        </h3>
        {!card.comments.length && (
          <p className="text-sm text-muted-foreground">No comments yet.</p>
        )}
        {card.comments.map((c) => (
          <article
            key={c.id}
            className="flex items-start gap-3 rounded-lg bg-muted p-3"
          >
            <MemberAvatar person={c.author} small />
            <div className="min-w-0">
              <p className="text-xs font-semibold">
                {c.author?.name || c.author?.email || "Former member"}
              </p>
              <time
                className="text-xs text-muted-foreground"
                dateTime={c.createdAt.toISOString()}
              >
                {c.createdAt.toISOString().slice(0, 16).replace("T", " ")} UTC
              </time>
              <p className="mt-2 whitespace-pre-wrap break-words text-sm">
                {c.body}
              </p>
            </div>
          </article>
        ))}
        {writable &&
          form(
            "comment",
            "Add comment",
            <textarea
              className={field}
              name="body"
              required
              maxLength={10000}
              placeholder="Add a comment to this card…"
              aria-label="Comment"
            />,
          )}
      </section>
      {writable && (
        <div className="flex gap-2 border-t pt-3">
          {form("duplicate", "Duplicate card")}
          {form("archive", "Archive card")}
        </div>
      )}
      {editable && !card.list.archivedAt && card.archivedAt && (
        <div className={section}>
          {form("restore", "Restore card")}
          {form(
            "delete",
            "Delete permanently",
            <label>
              <input type="checkbox" name="confirm" value="yes" required />{" "}
              Permanently delete this card and its contents
            </label>,
          )}
        </div>
      )}
    </dialog>
  );
}
