import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import {
  lockBoard,
  requireBoardPermission,
  PermissionError,
} from "@/server/services/permission";
export { PermissionError as BoardWriteError } from "@/server/services/permission";
// The board update checks membership and serializes rank changes until commit.
export async function authorizeWrite(
  tx: Prisma.TransactionClient,
  boardId: string,
  userId: string,
  permission: "cards" | "lists" | "move",
  expectedVersion?: number,
) {
  await lockBoard(tx, boardId);
  await requireBoardPermission(tx, userId, boardId, permission);
  const result = await tx.board.updateMany({
    where: {
      id: boardId,
      version: expectedVersion,
      archivedAt: null,
    },
    data: { version: { increment: 1 } },
  });
  if (!result.count)
    throw new PermissionError(
      expectedVersion === undefined
        ? "This board is unavailable for editing."
        : "The board changed or is unavailable. The latest order has been requested. Try the move again.",
    );
}
