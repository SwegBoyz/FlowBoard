import { z } from "zod";
const id = z.string().min(1).max(255);
export const moveSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("list"), id, beforeId: id.nullable() }),
  z.object({
    kind: z.literal("card"),
    id,
    from: id,
    to: id,
    beforeId: id.nullable(),
  }),
]);
export type Move = z.infer<typeof moveSchema>;
type Item = { id: string; archivedAt: Date | null };
export function projectMove<L extends Item & { cards: C[] }, C extends Item>(
  lanes: L[],
  move: Move,
): L[] {
  function insert<T extends Item>(items: T[], item: T) {
    const remaining = items.filter((i) => i.id !== item.id);
    const at =
      move.beforeId === null
        ? remaining.length
        : remaining.findIndex((i) => i.id === move.beforeId && !i.archivedAt);
    if (at === -1) return null;
    return [...remaining.slice(0, at), item, ...remaining.slice(at)];
  }
  if (move.kind === "list") {
    const lane = lanes.find((l) => l.id === move.id && !l.archivedAt);
    return lane ? (insert(lanes, lane) ?? lanes) : lanes;
  }
  const source = lanes.find((l) => l.id === move.from && !l.archivedAt),
    target = lanes.find((l) => l.id === move.to && !l.archivedAt);
  const card = source?.cards.find((c) => c.id === move.id && !c.archivedAt);
  if (!card || !target) return lanes;
  const cards = insert(target.cards, card);
  if (!cards) return lanes;
  return lanes.map((l) =>
    l === target
      ? { ...l, cards }
      : l === source
        ? { ...l, cards: l.cards.filter((c) => c.id !== card.id) }
        : l,
  );
}
