import { invitationExpired } from "@/features/membership/invitation";
import { recordActivity } from "@/server/services/activity";
import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { z } from "zod";
import { email } from "@/server/validation/auth";
import { getDatabase } from "@/server/db/client";
import {
  lockBoard,
  requireBoardPermission,
  PermissionError,
} from "@/server/services/permission";
import { can, type Permission } from "@/features/membership/permissions";

const collaborator = z.enum(["MEMBER", "VIEWER"]);
const id = z.string().min(1).max(255);
const command = z.discriminatedUnion("op", [
  z.strictObject({ op: z.literal("invite"), email, role: collaborator }),
  z.strictObject({ op: z.literal("revoke"), invitationId: id }),
  z.strictObject({ op: z.literal("role"), userId: id, role: collaborator }),
  z.strictObject({ op: z.literal("remove"), userId: id }),
  z.strictObject({ op: z.literal("transfer"), userId: id }),
  z.strictObject({ op: z.literal("leave") }),
]);
const permissions = {
  invite: "invite",
  revoke: "invite",
  role: "changeRole",
  remove: "remove",
  transfer: "transfer",
  leave: "leave",
} as const satisfies Record<z.infer<typeof command>["op"], Permission>;
export class MembershipError extends Error {}
const digest = (token: string) =>
  createHash("sha256").update(token).digest("hex");
export function roster(userId: string, boardId: string) {
  return getDatabase().$transaction(
    async (tx) => {
      const role = await requireBoardPermission(tx, userId, boardId, "view");
      const members = await tx.boardMember.findMany({
        where: { boardId },
        orderBy: [{ role: "asc" }, { joinedAt: "asc" }],
        select: {
          role: true,
          user: { select: { id: true, email: true, name: true } },
        },
      });
      const invitations = can(role, "invite")
        ? await tx.invitation.findMany({
            where: {
              boardId,
              status: "PENDING",
              expiresAt: { gt: new Date() },
            },
            orderBy: { createdAt: "desc" },
            select: { id: true, email: true, role: true, expiresAt: true },
          })
        : [];
      const board = await tx.board.findUniqueOrThrow({
        where: { id: boardId },
        select: { archivedAt: true, version: true },
      });
      return {
        members,
        invitations,
        role,
        version: board.version,
        archived: !!board.archivedAt,
      };
    },
    { isolationLevel: "RepeatableRead" },
  );
}
export function manageMembership(
  actor: string,
  boardId: string,
  input: unknown,
) {
  const data = command.parse(input);
  return getDatabase().$transaction(async (tx) => {
    await lockBoard(tx, boardId);
    await requireBoardPermission(tx, actor, boardId, permissions[data.op]);
    const key = (userId: string) => ({ boardId_userId: { boardId, userId } });
    const board = await tx.board.update({
      where: { id: boardId },
      data: { version: { increment: 1 } },
      select: { archivedAt: true },
    });
    if (data.op === "invite") {
      if (board.archivedAt)
        throw new MembershipError("Restore the board before inviting someone.");
      if (
        await tx.boardMember.count({
          where: { boardId, user: { email: data.email } },
        })
      )
        throw new MembershipError("That person already belongs to this board.");
      await tx.invitation.updateMany({
        where: { boardId, email: data.email, status: "PENDING" },
        data: { status: "REVOKED" },
      });
      const token = randomBytes(32).toString("base64url");
      const invitation = await tx.invitation.create({
        data: {
          boardId,
          invitedById: actor,
          email: data.email,
          role: data.role,
          tokenHash: digest(token),
          expiresAt: new Date(Date.now() + 7 * 86400000),
        },
      });
      await recordActivity(
        tx,
        boardId,
        actor,
        "CREATED",
        "INVITATION",
        invitation.id,
        `invited a collaborator as a ${data.role.toLowerCase()}`,
      );
      return { path: "/invite#" + token };
    }
    if (data.op === "revoke") {
      const result = await tx.invitation.updateMany({
        where: { boardId, id: data.invitationId, status: "PENDING" },
        data: { status: "REVOKED" },
      });
      if (!result.count) throw new MembershipError("Invitation unavailable.");
    } else if (data.op === "leave") {
      await tx.boardMember.delete({ where: key(actor) });
      await recordActivity(
        tx,
        boardId,
        actor,
        "DELETED",
        "MEMBERSHIP",
        actor,
        "left the board",
      );
    } else {
      if (data.userId === actor)
        throw new PermissionError("Choose another board member.");
      const target = await tx.boardMember.findUnique({
        where: key(data.userId),
        select: { role: true, user: { select: { name: true } } },
      });
      if (!target || !can(target.role, "leave"))
        throw new MembershipError(
          "Choose an existing collaborator on this board.",
        );
      const person = target.user.name || "a collaborator";
      if (
        data.op === "remove" ||
        data.op === "transfer" ||
        data.role !== target.role
      )
        await recordActivity(
          tx,
          boardId,
          actor,
          data.op === "remove" ? "DELETED" : "UPDATED",
          "MEMBERSHIP",
          data.userId,
          data.op === "remove"
            ? `removed ${person} from the board`
            : data.op === "transfer"
              ? `transferred ownership to ${person}`
              : `changed ${person}’s role from ${target.role.toLowerCase()} to ${data.role.toLowerCase()}`,
        );
      if (data.op === "remove")
        await tx.boardMember.delete({ where: key(data.userId) });
      else if (data.op === "role")
        await tx.boardMember.update({
          where: key(data.userId),
          data: { role: data.role },
        });
      else {
        await tx.boardMember.update({
          where: key(actor),
          data: { role: "MEMBER" },
        });
        await tx.boardMember.update({
          where: key(data.userId),
          data: { role: "OWNER" },
        });
        await tx.invitation.updateMany({
          where: { boardId, status: "PENDING" },
          data: { status: "REVOKED" },
        });
      }
    }
    return {};
  });
}
export function acceptInvitation(actor: string, input: unknown) {
  const { token } = z
    .strictObject({ token: z.string().regex(/^[A-Za-z0-9_-]{43}$/) })
    .parse(input);
  const tokenHash = digest(token);
  const unavailable = () =>
    new MembershipError(
      "This invitation is unavailable for this account. Check the invited email or request a new link.",
    );
  return getDatabase().$transaction(async (tx) => {
    const ref = await tx.invitation.findUnique({
      where: { tokenHash },
      select: { boardId: true },
    });
    if (!ref) throw unavailable();
    const { boardId } = ref;
    await lockBoard(tx, boardId);
    const user = await tx.user.findUnique({
      where: { id: actor },
      select: { email: true },
    });
    const invitation = await tx.invitation.findFirst({
      where: {
        tokenHash,
        boardId,
        status: "PENDING",
        board: { archivedAt: null },
      },
      select: { id: true, email: true, role: true, expiresAt: true },
    });
    if (
      !invitation ||
      invitationExpired(invitation.expiresAt) ||
      !user?.email ||
      invitation.email !== user.email ||
      !collaborator.safeParse(invitation.role).success
    )
      throw unavailable();
    if (await tx.boardMember.count({ where: { boardId, userId: actor } }))
      throw new MembershipError("You already belong to this board.");
    await tx.boardMember.create({
      data: { boardId, userId: actor, role: invitation.role },
    });
    await tx.invitation.update({
      where: { id: invitation.id },
      data: { status: "ACCEPTED", acceptedAt: new Date() },
    });
    await tx.board.update({
      where: { id: boardId },
      data: { version: { increment: 1 } },
    });
    await recordActivity(
      tx,
      boardId,
      actor,
      "CREATED",
      "MEMBERSHIP",
      actor,
      `joined the board as a ${invitation.role.toLowerCase()}`,
    );
    return { boardId };
  });
}
