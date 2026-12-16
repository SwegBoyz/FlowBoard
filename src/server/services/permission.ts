import "server-only";
import { can, type Permission } from "@/features/membership/permissions";
import type { Prisma } from "@/generated/prisma/client";
export class PermissionError extends Error {}
// All changes to access or board content take the same lock. Read membership
// in a separate statement AFTER acquiring it, so a concurrent revocation wins.
export async function lockBoard(tx: Prisma.TransactionClient, boardId: string) {
  const rows = await tx.$queryRaw<
    { id: string }[]
  >`SELECT id FROM "Board" WHERE id=${boardId} FOR UPDATE`;
  if (!rows.length) throw new PermissionError("This board is unavailable.");
}
export async function requireBoardPermission(
  tx: Prisma.TransactionClient,
  userId: string,
  boardId: string,
  permission: Permission,
) {
  const membership = await tx.boardMember.findUnique({
    where: { boardId_userId: { boardId, userId } },
    select: { role: true },
  });
  if (!membership || !can(membership.role, permission))
    throw new PermissionError("This board is unavailable.");
  return membership.role;
}
