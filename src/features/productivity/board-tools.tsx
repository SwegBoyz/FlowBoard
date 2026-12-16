"use client";
import {
  useActionState,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { ListFilter, Plus, Search, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { CardPreview } from "@/features/cards/card-ui";
import { cardAction } from "@/features/cards/actions";
import type { boardDetail } from "@/server/db/board-management";
import { submitCardForm } from "./submit";
type Lane = NonNullable<
  Awaited<ReturnType<typeof boardDetail>>
>["board"]["lists"][number];
const initial = {
  priority: "",
  assignee: "",
  due: "",
  completion: "",
  overdue: "",
  label: "",
};
type Key = keyof typeof initial;
function Composer({
  board,
  lists,
  close,
}: {
  board: string;
  lists: Lane[];
  close: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    ref.current?.showModal();
  }, []);
  const [error, action, pending] = useActionState(
    async (previous: string, data: FormData) => {
      const message = await cardAction(previous, data);
      if (!message) close();
      return message;
    },
    "",
  );
  return (
    <dialog
      ref={ref}
      className="workspace-dialog"
      aria-labelledby="new-card-title"
      onClose={close}
    >
      <header className="mb-4 flex items-center justify-between">
        <h2 id="new-card-title" className="text-lg font-semibold">
          New card
        </h2>
        <Button
          size="icon"
          variant="ghost"
          onClick={close}
          aria-label="Close dialog"
        >
          <X />
        </Button>
      </header>
      <form
        action={action}
        onKeyDown={submitCardForm}
        className="grid gap-4 text-sm"
      >
        <input type="hidden" name="boardId" value={board} />
        <input type="hidden" name="op" value="create" />
        <label>
          Title
          <input
            autoFocus
            required
            maxLength={200}
            name="title"
            className="tool-input mt-1 w-full"
          />
        </label>
        <label>
          List
          <select name="listId" className="tool-input mt-1 w-full">
            {lists.map((l) => (
              <option key={l.id} value={l.id}>
                {l.title}
              </option>
            ))}
          </select>
        </label>
        {error && <p role="alert">{error}</p>}
        <Button type="submit" disabled={pending}>
          {pending ? "Saving…" : "Create card"}
        </Button>
      </form>
    </dialog>
  );
}

export function BoardTools({
  board,
  lists,
  editable,
  children,
}: {
  board: string;
  lists: Lane[];
  editable: boolean;
  children: ReactNode;
}) {
  const [input, setInput] = useState(""),
    [query, setQuery] = useState(""),
    [filters, setFilters] = useState(initial),
    [show, setShow] = useState(false),
    [compose, setCompose] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setQuery(input.trim().toLowerCase()), 180);
    return () => clearTimeout(timer);
  }, [input]);
  const active = useMemo(() => lists.filter((l) => !l.archivedAt), [lists]);
  const { members, labels } = useMemo(() => {
    const members = new Map<string, string>(),
      labels = new Map<string, string>();
    if (show)
      for (const list of active)
        for (const c of list.cards) {
          if (c.archivedAt) continue;
          for (const {
            member: { user },
          } of c.assignments)
            members.set(user.id, user.name || user.email || "Board member");
          for (const { label } of c.labels) labels.set(label.id, label.name);
        }
    return { members, labels };
  }, [active, show]);
  const today = new Date().toISOString().slice(0, 10),
    week = new Date(Date.parse(today) + 7 * 86400000)
      .toISOString()
      .slice(0, 10);
  const count = Object.values(filters).filter(Boolean).length,
    filtering = !!query || count > 0;
  const groups = useMemo(
    () =>
      !filtering
        ? []
        : active
            .map((list) => ({
              list,
              cards: list.cards.filter((c) => {
                if (c.archivedAt) return false;
                const people = c.assignments.map((a) => a.member.user);
                const done = Boolean(c.completedAt) || list.completesCards,
                  date = c.dueAt?.toISOString().slice(0, 10),
                  late = !!date && date < today && !done;
                return (
                  (!query ||
                    [
                      c.title,
                      c.description,
                      ...people.flatMap((p) => [p.name, p.email]),
                      ...c.labels.map((l) => l.label.name),
                    ].some((v) => v?.toLowerCase().includes(query))) &&
                  (!filters.priority || filters.priority === c.priority) &&
                  (!filters.assignee ||
                    (filters.assignee === "unassigned"
                      ? !people.length
                      : people.some((p) => p.id === filters.assignee))) &&
                  (!filters.label ||
                    c.labels.some((l) => l.label.id === filters.label)) &&
                  (!filters.completion ||
                    done === (filters.completion === "complete")) &&
                  (!filters.overdue || late === (filters.overdue === "late")) &&
                  (!filters.due ||
                    (filters.due === "none"
                      ? !date
                      : filters.due === "today"
                        ? date === today
                        : !!date && date >= today && date < week))
                );
              }),
            }))
            .filter((g) => g.cards.length),
    [active, filters, filtering, query, today, week],
  );
  const matches = groups.reduce((n, g) => n + g.cards.length, 0);
  function select(key: Key, label: string, options: string[][]) {
    return (
      <label className="grid gap-1 text-xs font-medium">
        {label}
        <select
          className="tool-input"
          aria-label={label}
          value={filters[key]}
          onChange={(e) => setFilters({ ...filters, [key]: e.target.value })}
        >
          <option value="">Any</option>
          {options.map(([id, name]) => (
            <option key={id} value={id}>
              {name}
            </option>
          ))}
        </select>
      </label>
    );
  }
  function clear() {
    setInput("");
    setQuery("");
    setFilters(initial);
  }
  return (
    <>
      <div className="mb-5 space-y-3 border-y py-3">
        <div className="flex flex-wrap items-center gap-2">
          <label className="flex min-w-40 flex-1 items-center gap-2 rounded-md border bg-card px-3">
            <Search size={16} aria-hidden="true" />
            <input
              type="search"
              className="h-10 min-w-0 flex-1 bg-transparent text-sm"
              aria-label="Search board cards"
              placeholder="Search cards"
              maxLength={120}
              value={input}
              onChange={(e) => setInput(e.target.value)}
            />
          </label>
          <Button
            variant="ghost"
            aria-expanded={show}
            onClick={() => setShow(!show)}
          >
            <ListFilter />
            Filters{count > 0 && " (" + count + ")"}
          </Button>
          {(count > 0 || input) && (
            <Button variant="ghost" onClick={clear}>
              Clear all
            </Button>
          )}
          {editable && active.length > 0 && (
            <Button data-create-card onClick={() => setCompose(true)}>
              <Plus />
              New card
            </Button>
          )}
        </div>
        {show && (
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-6">
            {select(
              "priority",
              "Priority",
              ["URGENT", "HIGH", "MEDIUM", "LOW", "NONE"].map((p) => [
                p,
                p.charAt(0) + p.slice(1).toLowerCase(),
              ]),
            )}
            {select("assignee", "Assignee", [
              ["unassigned", "Unassigned"],
              ...members,
            ])}
            {select("label", "Label", [...labels])}
            {select("due", "Due date", [
              ["today", "Today (UTC)"],
              ["week", "Next 7 days"],
              ["none", "No due date"],
            ])}
            {select("completion", "Completion", [
              ["complete", "Completed"],
              ["open", "Incomplete"],
            ])}
            {select("overdue", "Overdue status", [
              ["late", "Overdue"],
              ["onTime", "Not overdue"],
            ])}
          </div>
        )}
      </div>
      {compose && editable && (
        <Composer
          board={board}
          lists={active}
          close={() => setCompose(false)}
        />
      )}
      {filtering ? (
        <section>
          <p role="status" className="mb-4 text-sm text-muted-foreground">
            {matches
              ? matches + " matching " + (matches === 1 ? "card" : "cards")
              : "No matching cards."}
          </p>
          <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
            {groups.map(({ list, cards }) => (
              <section key={list.id} className="space-y-2">
                <h2 className="text-sm font-semibold">{list.title}</h2>
                <MatchedCards cards={cards} board={board} list={list} />
              </section>
            ))}
          </div>
        </section>
      ) : (
        children
      )}
    </>
  );
}

function MatchedCards({
  cards,
  board,
  list,
}: {
  cards: Lane["cards"];
  board: string;
  list: Lane;
}) {
  const [limit, setLimit] = useState(30);
  return (
    <>
      {cards.slice(0, limit).map((card) => (
        <CardPreview
          key={card.id}
          card={card}
          boardId={board}
          listId={list.id}
          completeList={list.completesCards}
        />
      ))}
      {cards.length > limit && (
        <Button variant="ghost" onClick={() => setLimit((n) => n + 30)}>
          Show more matches
        </Button>
      )}
    </>
  );
}
