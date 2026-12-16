"use client";
import { useActionState, useEffect, useRef, useState } from "react";
import { Ellipsis, Plus, Star, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { boardAction, recordVisit } from "./actions";
import { templateNames } from "./templates";
export type BoardSummary = {
  id: string;
  title: string;
  description: string | null;
  archivedAt: Date | null;
};
type Operation =
  "create" | "edit" | "archive" | "restore" | "duplicate" | "delete";
const titles = {
  create: "Create board",
  edit: "Edit board",
  archive: "Archive board",
  restore: "Restore board",
  duplicate: "Duplicate board",
  delete: "Permanently delete board",
};
const input = "mt-1.5 w-full rounded-md border bg-background px-3 py-2";
function ActionDialog({
  op,
  board,
  close,
}: {
  op: Operation;
  board?: BoardSummary;
  close: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    dialog.current?.showModal();
  }, []);
  const [error, action, pending] = useActionState(
    async (prev: string, data: FormData) => {
      const message = await boardAction(prev, data);
      if (!message) close();
      return message;
    },
    "",
  );
  return (
    <dialog
      ref={dialog}
      aria-labelledby="action-title"
      onClose={close}
      className="fixed inset-0 m-auto w-[min(28rem,94vw)] rounded-xl border bg-card p-6 text-foreground shadow-xl backdrop:bg-black/45"
    >
      <div className="mb-5 flex items-center justify-between">
        <h2 id="action-title" className="text-xl font-semibold">
          {titles[op]}
        </h2>
        <Button
          variant="ghost"
          size="icon"
          aria-label="Close dialog"
          onClick={close}
        >
          <X />
        </Button>
      </div>
      <form action={action} className="grid gap-4 text-sm">
        <input type="hidden" name="operation" value={op} />
        {board && <input type="hidden" name="boardId" value={board.id} />}
        {op === "create" || op === "edit" ? (
          <>
            <label>
              Board title
              <input
                className={input}
                required
                maxLength={160}
                name="title"
                defaultValue={board?.title}
              />
            </label>
            <label>
              Description
              <textarea
                className={input}
                rows={3}
                name="description"
                maxLength={10000}
                defaultValue={board?.description ?? ""}
              />
            </label>
            {op === "create" && (
              <label>
                Template
                <select name="template" className={input}>
                  {templateNames.map((name) => (
                    <option key={name}>{name}</option>
                  ))}
                </select>
              </label>
            )}
          </>
        ) : (
          <p>
            {op === "delete"
              ? "This permanently deletes the board and all its contents."
              : op === "archive"
                ? "You can restore this board from Archived."
                : op === "duplicate"
                  ? "Copy the lists, cards, labels, and checklists into a private board."
                  : "Return this board to the active workspace."}{" "}
            <strong>{board?.title}</strong>
          </p>
        )}
        {error && <p role="alert">{error}</p>}
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={close}>
            Cancel
          </Button>
          <Button
            type="submit"
            className={
              op === "delete" ? "bg-destructive text-white" : undefined
            }
            disabled={pending}
          >
            {pending ? "Saving…" : op === "edit" ? "Save changes" : titles[op]}
          </Button>
        </div>
      </form>
    </dialog>
  );
}
export function CreateBoardButton() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button onClick={() => setOpen(true)}>
        <Plus />
        Create board
      </Button>
      {open && <ActionDialog op="create" close={() => setOpen(false)} />}
    </>
  );
}
export function BoardControls({
  board,
  owner,
  starred,
}: {
  board: BoardSummary;
  owner: boolean;
  starred: boolean;
}) {
  const [op, setOp] = useState<Operation | null>(null);
  const [error, action, pending] = useActionState(boardAction, "");
  const menu = useRef<HTMLDetailsElement>(null);
  const options: Operation[] = board.archivedAt
    ? ["restore", "delete"]
    : ["edit", "duplicate", "archive"];
  return (
    <div className="flex items-center gap-1">
      <form action={action}>
        <input type="hidden" name="boardId" value={board.id} />
        <input
          type="hidden"
          name="operation"
          value={starred ? "unstar" : "star"}
        />
        <Button
          type="submit"
          variant="ghost"
          size="icon"
          aria-label={starred ? "Unstar board" : "Star board"}
          aria-pressed={starred}
          disabled={pending}
        >
          <Star className={starred ? "fill-current text-primary" : ""} />
        </Button>
        {error && (
          <span role="alert" className="text-xs">
            {error}
          </span>
        )}
      </form>
      {owner && (
        <details ref={menu} className="relative">
          <summary
            aria-label="Board options"
            className="grid size-9 cursor-pointer list-none place-items-center rounded-md hover:bg-muted"
          >
            <Ellipsis size={18} />
          </summary>
          <div className="absolute right-0 z-10 min-w-44 rounded-md border bg-card p-1 shadow-lg">
            {options.map((option) => (
              <button
                key={option}
                className="block w-full rounded px-3 py-2 text-left text-sm hover:bg-muted"
                onClick={() => {
                  menu.current?.removeAttribute("open");
                  setOp(option);
                }}
              >
                {titles[option]}
              </button>
            ))}
          </div>
        </details>
      )}
      {op && <ActionDialog board={board} op={op} close={() => setOp(null)} />}
    </div>
  );
}
export function Visit({ id }: { id: string }) {
  useEffect(() => {
    void recordVisit(id).catch(() => {});
  }, [id]);
  return null;
}
