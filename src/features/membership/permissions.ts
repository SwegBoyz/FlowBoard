import type { BoardRole } from "@/generated/prisma/client";

const all: BoardRole[] = ["OWNER", "MEMBER", "VIEWER"];
const editors: BoardRole[] = ["OWNER", "MEMBER"];
const owner: BoardRole[] = ["OWNER"];
export const rolesFor = {
  view: all,
  analytics: all,
  readSummaries: all,
  preferences: all,
  cards: editors,
  lists: editors,
  move: editors,
  generateSummary: editors,
  settings: owner,
  invite: owner,
  remove: owner,
  changeRole: owner,
  transfer: owner,
  leave: ["MEMBER", "VIEWER"],
} satisfies Record<string, BoardRole[]>;
export type Permission = keyof typeof rolesFor;
export function can(role: BoardRole, permission: Permission) {
  return (rolesFor[permission] as readonly BoardRole[]).includes(role);
}
