import "server-only";

import { findActiveBoardMembership, insertBoard } from "@/server/db/boards";
import { createBoardSchema } from "@/server/validation/boards";

// The caller supplies the authenticated user's ID separately from user input.
export function createBoard(actorId: string, input: unknown) {
  return insertBoard({ ...createBoardSchema.parse(input), ownerId: actorId });
}

export async function getBoardForMember(boardId: string, actorId: string) {
  const membership = await findActiveBoardMembership(boardId, actorId);
  if (!membership) return null;

  const { role, board } = membership;

  return {
    ...board,
    role,
    lists: board.lists.map((list) => ({
      ...list,
      cards: list.cards.map((card) => ({
        ...card,
        isCompleted: list.completesCards || card.completedAt !== null,
      })),
    })),
  };
}
