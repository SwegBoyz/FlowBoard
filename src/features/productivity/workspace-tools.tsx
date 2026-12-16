"use client";
import { useEffect, useState, useRef } from "react";
import Link from "next/link";
import { Keyboard, Search, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { searchCards } from "@/server/services/search";
type Results = Awaited<ReturnType<typeof searchCards>>;
export function WorkspaceTools() {
  const [mode, setMode] = useState<"search" | "help" | null>(null);
  const [query, setQuery] = useState(""),
    [result, setResult] = useState<{
      query: string;
      items: Results;
      error?: string;
    } | null>(null),
    [retry, setRetry] = useState(0),
    [offline, setOffline] = useState(false);
  const ref = useRef<HTMLDialogElement>(null);
  const searchInput = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (mode === "search") searchInput.current?.focus();
  }, [mode]);
  const term = query.trim();
  function open(which: "search" | "help") {
    setQuery("");
    setResult(null);
    setMode(which);
    ref.current?.showModal();
  }
  useEffect(() => {
    function network() {
      setOffline(!navigator.onLine);
    }
    function keys(e: KeyboardEvent) {
      const target = e.target;
      if (
        !(target instanceof HTMLElement) ||
        e.defaultPrevented ||
        e.isComposing ||
        e.repeat ||
        e.altKey
      )
        return;
      if (
        target.closest(
          'input,textarea,select,[contenteditable]:not([contenteditable="false"]),[role="textbox"]',
        ) ||
        document.querySelector(
          "dialog[open], [aria-pressed='true'][aria-roledescription='draggable']",
        )
      )
        return;
      if (
        (e.metaKey || e.ctrlKey) &&
        !e.shiftKey &&
        e.key.toLowerCase() === "k"
      ) {
        e.preventDefault();
        open("search");
      }
      if (
        !e.metaKey &&
        !e.ctrlKey &&
        !e.shiftKey &&
        e.key.toLowerCase() === "n"
      ) {
        const button =
          document.querySelector<HTMLButtonElement>("[data-create-card]");
        if (button && !button.disabled) {
          e.preventDefault();
          button.click();
        }
      }
    }
    network();
    window.addEventListener("online", network);
    window.addEventListener("offline", network);
    window.addEventListener("keydown", keys);
    return () => {
      window.removeEventListener("keydown", keys);
      window.removeEventListener("online", network);
      window.removeEventListener("offline", network);
    };
  }, []);
  useEffect(() => {
    if (mode !== "search" || !term) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const response = await fetch(
          "/api/search?q=" + encodeURIComponent(term),
          { signal: controller.signal, cache: "no-store" },
        );
        if (!response.ok)
          throw Error(
            response.status === 401
              ? "Your session has expired. Sign in again."
              : "Search unavailable. Check your connection and retry.",
          );
        const items: Results = await response.json();
        if (!controller.signal.aborted) setResult({ query: term, items });
      } catch (e) {
        if (!controller.signal.aborted)
          setResult({
            query: term,
            items: [],
            error:
              e instanceof Error && e.message.includes("session")
                ? e.message
                : "Search unavailable. Check your connection and retry.",
          });
      }
    }, 250);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [mode, term, retry]);
  return (
    <>
      <Button
        variant="ghost"
        size="icon"
        aria-label="Search all boards"
        title="Search all boards"
        onClick={() => open("search")}
      >
        <Search />
      </Button>
      <Button
        variant="ghost"
        size="icon"
        aria-label="Keyboard shortcuts"
        title="Keyboard shortcuts"
        onClick={() => open("help")}
      >
        <Keyboard />
      </Button>
      {offline && (
        <p
          role="status"
          className="fixed inset-x-0 bottom-0 z-50 bg-foreground p-2 text-center text-sm text-background"
        >
          You’re offline. Reconnect to search or save changes.
        </p>
      )}
      <dialog
        ref={ref}
        onClose={() => setMode(null)}
        className="workspace-dialog"
        aria-labelledby="tool-title"
      >
        <header className="flex items-center justify-between">
          <h2 id="tool-title" className="text-lg font-semibold">
            {mode === "help" ? "Keyboard shortcuts" : "Search all boards"}
          </h2>
          <Button
            variant="ghost"
            size="icon"
            aria-label="Close dialog"
            onClick={() => ref.current?.close()}
          >
            <X />
          </Button>
        </header>
        {mode === "help" ? (
          <dl className="mt-4 divide-y">
            {[
              ["N", "Create a card on an editable board"],
              ["Esc", "Close the active dialog"],
              ["⌘ / Ctrl + K", "Search across your boards"],
              ["⌘ / Ctrl + Enter", "Submit the current card form"],
            ].map(([key, label]) => (
              <div
                key={key}
                className="flex items-center justify-between gap-3 py-3 text-sm"
              >
                <dt>{label}</dt>
                <dd>
                  <kbd>{key}</kbd>
                </dd>
              </div>
            ))}
          </dl>
        ) : (
          <>
            <input
              ref={searchInput}
              aria-label="Search all cards"
              className="tool-input my-3 w-full"
              type="search"
              placeholder="Task, description, label or member"
              maxLength={120}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            <div aria-live="polite" className="text-sm">
              {!term ? (
                "Search active cards across your boards."
              ) : result?.query !== term ? (
                "Searching…"
              ) : result.error ? (
                <>
                  {result.error}{" "}
                  <button
                    className="underline"
                    onClick={() => {
                      setResult(null);
                      setRetry((n) => n + 1);
                    }}
                  >
                    Retry
                  </button>
                </>
              ) : !result.items.length ? (
                "No matching cards."
              ) : (
                <>
                  <p className="mb-2 text-xs text-muted-foreground">
                    {result.items.length === 25
                      ? "Showing the first 25 matches"
                      : result.items.length + " matches"}
                  </p>
                  <ul className="divide-y">
                    {result.items.map((c) => (
                      <li key={c.id}>
                        <Link
                          prefetch={false}
                          onClick={() => ref.current?.close()}
                          className="block rounded px-2 py-3 hover:bg-muted"
                          href={`/boards/${encodeURIComponent(c.boardId)}?list=${encodeURIComponent(c.listId)}&card=${encodeURIComponent(c.id)}`}
                        >
                          <strong className="block break-words">
                            {c.title}
                          </strong>
                          <span className="text-xs text-muted-foreground">
                            {c.list.board.title} · {c.list.title}
                          </span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </div>
          </>
        )}
      </dialog>
    </>
  );
}
