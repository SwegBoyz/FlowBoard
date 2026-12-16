"use server";
import { auth } from "@/auth";
import { persistMove } from "@/server/services/movement";
import { BoardWriteError } from "@/server/services/board-write";
import { revalidatePath } from "next/cache";
import type { Move } from "./model";
export async function saveMove(boardId: string, version: number, move: Move) {
  const user = (await auth())?.user?.id;
  if (!user) return "Sign in again to move items.";
  try {
    await persistMove(user, { boardId, version, move });
  } catch (e) {
    return e instanceof BoardWriteError
      ? e.message
      : "Could not save the move. The previous order has been restored.";
  }
  revalidatePath("/boards/" + encodeURIComponent(boardId));
  return null;
}
