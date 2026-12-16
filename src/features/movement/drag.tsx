"use client";
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  useDraggable,
  useDroppable,
  type CollisionDetection,
  type KeyboardCoordinateGetter,
} from "@dnd-kit/core";
import {
  createContext,
  useContext,
  useId,
  useEffect,
  useOptimistic,
  useRef,
  useState,
  useTransition,
  type ReactNode,
} from "react";
import { GripVertical } from "lucide-react";
import { useRouter } from "next/navigation";
import { CardPreview } from "@/features/cards/card-ui";
import { saveMove } from "./actions";
import { projectMove, type Move } from "./model";
import type { boardDetail } from "@/server/db/board-management";
type Lane = NonNullable<
  Awaited<ReturnType<typeof boardDetail>>
>["board"]["lists"][number];
type Source = {
  kind: "card" | "list";
  id: string;
  lane: string;
  title: string;
};
type Slot = { kind: Source["kind"]; lane: string; before: string | null };
const slotId = (s: Slot) => JSON.stringify([s.kind, s.lane, s.before]);
const Busy = createContext(false);
export function Item({
  source,
  children,
}: {
  source: Source;
  children: ReactNode;
}) {
  const busy = useContext(Busy);
  const { setNodeRef, setActivatorNodeRef, attributes, listeners, isDragging } =
    useDraggable({
      id: source.kind + source.id,
      data: source,
      disabled: busy,
    });
  return (
    <div
      ref={setNodeRef}
      data-drag-item={source.kind}
      data-item-id={source.id}
      data-lane={source.lane}
      className={
        "relative shrink-0 self-start [&>a]:pr-9 " +
        (isDragging ? "opacity-40" : "")
      }
    >
      <button
        type="button"
        ref={setActivatorNodeRef}
        {...attributes}
        {...listeners}
        disabled={busy}
        aria-label={"Move " + source.kind + " " + source.title}
        className="absolute right-1 top-1 z-10 flex size-7 touch-none cursor-grab items-center justify-center rounded text-muted-foreground hover:bg-accent focus-visible:ring-2 active:cursor-grabbing"
      >
        <GripVertical size={16} />
      </button>
      {children}
    </div>
  );
}
export function Marker({
  kind,
  lane,
  before,
}: {
  kind: Source["kind"];
  lane: string;
  before: string | null;
}) {
  const slot = { kind, lane, before };
  const { setNodeRef, isOver } = useDroppable({ id: slotId(slot), data: slot });
  return (
    <span
      aria-hidden
      ref={setNodeRef}
      className={
        "pointer-events-none absolute z-20 rounded transition-colors " +
        (kind === "list" ? "inset-y-0 left-0 w-1" : "inset-x-0 top-0 h-1") +
        (isOver ? " bg-primary" : " bg-transparent")
      }
    />
  );
}
export function DragBoard({
  board,
  version,
  lists,
  children,
}: {
  board: string;
  version: number;
  lists: Lane[];
  children: (lanes: Lane[]) => ReactNode;
}) {
  const router = useRouter(),
    contextId = useId(),
    locked = useRef(false),
    startVersion = useRef(version),
    keyboardSlot = useRef<Slot | null>(null);
  const [error, setError] = useState(""),
    [saving, transition] = useTransition();
  const [lanes, apply] = useOptimistic(lists, (state, move: Move) =>
    projectMove(state, move),
  );
  const active = lanes.filter((l) => !l.archivedAt);
  const [preview, setPreview] = useState<{
    source: Source;
    width: number;
    height: number;
  } | null>(null);
  const [keyboardTarget, setKeyboardTarget] = useState<Slot | null>(null);
  const keyboardFocus = useRef<string | null>(null);
  useEffect(() => {
    if (saving || !keyboardFocus.current) return;
    document
      .querySelector<HTMLButtonElement>(
        '[data-item-id="' + CSS.escape(keyboardFocus.current) + '"] > button',
      )
      ?.focus({ preventScroll: true });
    keyboardFocus.current = null;
  }, [saving]);
  const previewLane =
    preview && active.find((l) => l.id === preview.source.lane);
  const previewCards =
    previewLane?.cards.filter(
      (c) =>
        !c.archivedAt &&
        (preview?.source.kind === "list" || c.id === preview?.source.id),
    ) ?? [];
  function choices(source: Source, lane: string) {
    return (
      source.kind === "list"
        ? active
        : (active
            .find((l) => l.id === lane)
            ?.cards.filter((c) => !c.archivedAt) ?? [])
    )
      .filter((i) => i.id !== source.id)
      .map((i) => i.id);
  }
  function initial(source: Source): Slot {
    const siblings =
      source.kind === "list"
        ? active
        : (active
            .find((l) => l.id === source.lane)
            ?.cards.filter((c) => !c.archivedAt) ?? []);
    return {
      kind: source.kind,
      lane: source.kind === "list" ? "" : source.lane,
      before:
        siblings[siblings.findIndex((i) => i.id === source.id) + 1]?.id ?? null,
    };
  }
  const keys: KeyboardCoordinateGetter = (
    event,
    { context, currentCoordinates },
  ) => {
    const source = context.active?.data.current as Source;
    if (!source) return;
    if (
      !["ArrowLeft", "ArrowRight", "ArrowDown", "ArrowUp"].includes(event.code)
    )
      return;
    event.preventDefault();
    const slot = keyboardSlot.current ?? initial(source);
    // Progressive lanes expose one final slot before the first unrendered card.
    const mountedChoices = (lane: string) =>
      [...choices(source, lane), null].filter(
        (before) =>
          context.droppableContainers.get(
            slotId({ kind: source.kind, lane, before }),
          )?.node.current,
      );
    const options = mountedChoices(slot.lane);
    let index = options.indexOf(slot.before),
      lane = slot.lane;
    const delta =
      event.code === "ArrowRight" || event.code === "ArrowDown" ? 1 : -1;
    const horizontal =
      event.code === "ArrowLeft" || event.code === "ArrowRight";
    if (source.kind === "card" && horizontal) {
      const targets = active.filter((l) => !l.isCollapsed);
      lane =
        targets[
          Math.max(
            0,
            Math.min(
              targets.length - 1,
              targets.findIndex((l) => l.id === lane) + delta,
            ),
          )
        ]?.id ?? lane;
    } else if ((source.kind === "list") === horizontal) {
      index += delta;
    } else return;
    const targetChoices = mountedChoices(lane);
    if (!targetChoices.length) return;
    const next = {
      kind: source.kind,
      lane,
      before:
        targetChoices[Math.max(0, Math.min(targetChoices.length - 1, index))],
    };
    keyboardSlot.current = next;
    // A scroll-only arrow move can leave dnd-kit without a new collision frame.
    // Render the logical destination as soon as the keyboard has selected it.
    setKeyboardTarget(next);
    const el = context.droppableContainers.get(slotId(next))?.node.current;
    el?.scrollIntoView({ block: "nearest", inline: "nearest" });
    const rect = el?.getBoundingClientRect(),
      current = context.collisionRect;
    return rect && current
      ? {
          x: currentCoordinates.x + rect.left - current.left,
          y: currentCoordinates.y + rect.top - current.top,
        }
      : currentCoordinates;
  };
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: keys }),
  );
  const collision: CollisionDetection = ({
    active: drag,
    pointerCoordinates: point,
    droppableContainers,
  }) => {
    const source = drag.data.current as Source;
    let target = keyboardTarget ?? keyboardSlot.current ?? initial(source);
    if (point) {
      const track = droppableContainers[0]?.node.current?.closest(
        '[aria-label="Kanban lists"]',
      );
      if (!track) return [];
      const bounds = track.getBoundingClientRect();
      if (
        point.x < bounds.left ||
        point.x > bounds.right ||
        point.y < bounds.top ||
        point.y > bounds.bottom
      )
        return [];
      const columns = Array.from(
        track.querySelectorAll<HTMLElement>('[data-drag-item="list"]'),
      );
      const center = (el: HTMLElement) => {
        const r = el.getBoundingClientRect();
        return r.x + r.width / 2;
      };
      if (source.kind === "list") {
        target = {
          kind: "list",
          lane: "",
          before:
            columns.find(
              (el) => el.dataset.itemId !== source.id && point.x < center(el),
            )?.dataset.itemId ?? null,
        };
      } else {
        const column = columns.reduce<HTMLElement | undefined>(
          (best, el) =>
            !best ||
            Math.abs(center(el) - point.x) < Math.abs(center(best) - point.x)
              ? el
              : best,
          undefined,
        );
        if (!column) return [];
        const cards = Array.from(
          column.querySelectorAll<HTMLElement>('[data-drag-item="card"]'),
        );
        target = {
          kind: "card",
          lane: column.dataset.lane!,
          before:
            cards.find((el) => {
              const r = el.getBoundingClientRect();
              return (
                el.dataset.itemId !== source.id && point.y < r.y + r.height / 2
              );
            })?.dataset.itemId ??
            column.querySelector<HTMLElement>("section[data-next-card]")
              ?.dataset.nextCard ??
            null,
        };
      }
    }
    const id = slotId(target);
    return droppableContainers.some((c) => c.id === id) ? [{ id }] : [];
  };
  return (
    <Busy.Provider value={saving}>
      <DndContext
        id={contextId}
        sensors={sensors}
        collisionDetection={collision}
        accessibility={{
          screenReaderInstructions: {
            draggable:
              "Press space to pick up. Use left and right to change lists, or up and down to position a card. Press space to drop or Escape to cancel.",
          },
          announcements: {
            onDragStart: ({ active: a }) =>
              "Picked up " + a.data.current?.title,
            onDragOver: ({ over }) => {
              const s = over?.data.current as Slot | undefined;
              if (!s) return "Outside a drop location";
              const l = active.find((l) => l.id === s.lane);
              const next = (s.kind === "list" ? active : l?.cards)?.find(
                (i) => i.id === s.before,
              );
              return (
                (l ? l.title + ", " : "") +
                (next ? "before " + next.title : "at the end")
              );
            },
            onDragEnd: ({ active, over }) =>
              over
                ? "Dropped " + active.data.current?.title + "."
                : "No drop location selected.",
            onDragCancel: () => "Move cancelled.",
          },
        }}
        onDragStart={({ active: a }) => {
          setKeyboardTarget(null);
          startVersion.current = version;
          keyboardSlot.current = initial(a.data.current as Source);
          const src = a.data.current as Source;
          const el = document.querySelector<HTMLElement>(
            '[data-item-id="' + CSS.escape(src.id) + '"]',
          );
          const r = el?.getBoundingClientRect();
          setPreview({
            source: src,
            width: r?.width ?? 250,
            height: r?.height ?? 60,
          });
          setError("");
        }}
        onDragCancel={() => setPreview(null)}
        onDragEnd={({ active: a, over, activatorEvent }) => {
          setPreview(null);
          const slot =
            activatorEvent instanceof KeyboardEvent
              ? keyboardSlot.current
              : (over?.data.current as Slot | undefined);
          if (!slot || locked.current) return;
          const src = a.data.current as Source;
          if (slotId(initial(src)) === slotId(slot)) return;
          const move: Move =
            src.kind === "list"
              ? { kind: "list", id: src.id, beforeId: slot.before }
              : {
                  kind: "card",
                  id: src.id,
                  from: src.lane,
                  to: slot.lane,
                  beforeId: slot.before,
                };
          if (activatorEvent instanceof KeyboardEvent)
            keyboardFocus.current = src.id;
          const expected = startVersion.current;
          locked.current = true;
          transition(async () => {
            apply(move);
            try {
              const message = await saveMove(board, expected, move);
              if (message) {
                setError(message);
                router.refresh();
              }
            } catch {
              setError(
                "Could not confirm the move. Refreshing the saved order.",
              );
              router.refresh();
            } finally {
              locked.current = false;
            }
          });
        }}
      >
        {error && (
          <p role="alert" className="mb-2 text-sm text-destructive">
            {error}
          </p>
        )}
        {children(lanes)}
        <DragOverlay>
          {preview && (
            <div
              style={{ width: preview.width, height: preview.height }}
              inert
              aria-hidden
              className={
                "pointer-events-none overflow-hidden rounded-xl ring-1 ring-primary/30 shadow-xl " +
                (preview.source.kind === "list"
                  ? "bg-muted p-3"
                  : "bg-card [&>a]:pr-9")
              }
            >
              {preview.source.kind === "list" && (
                <div className="mb-3">
                  <p className="text-sm font-semibold">
                    {preview.source.title}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {previewCards.length} cards
                  </p>
                </div>
              )}
              {previewLane &&
                (preview.source.kind === "card" || !previewLane.isCollapsed) &&
                previewCards
                  .slice(0, 8)
                  .map((c) => (
                    <CardPreview
                      key={c.id}
                      card={c}
                      boardId={board}
                      listId={previewLane.id}
                      completeList={previewLane.completesCards}
                    />
                  ))}
            </div>
          )}
        </DragOverlay>
      </DndContext>
    </Busy.Provider>
  );
}
