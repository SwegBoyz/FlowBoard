"use server";
import { auth } from "@/auth";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createBoard } from "@/server/services/boards";
import {
  manageBoard,
  duplicateBoard,
  setPreference,
} from "@/server/db/board-management";
import { createBoardSchema } from "@/server/validation/boards";
async function actor() {
  const id = (await auth())?.user?.id;
  if (!id) redirect("/login");
  return id;
}
export async function boardAction(_: string, form: FormData) {
  const user = await actor();
  const op = form.get("operation");
  const id = form.get("boardId");
  let destination: string | undefined;
  try {
    if (op === "create" || op === "edit") {
      const parsed = createBoardSchema.safeParse({
        title: form.get("title"),
        description: form.get("description"),
        template: form.get("template") ?? undefined,
      });
      if (!parsed.success)
        return "Enter a title of up to 160 characters, a valid template, and a description under 10,001 characters.";
      if (op === "create")
        destination = "/boards/" + (await createBoard(user, parsed.data)).id;
      else if (
        typeof id !== "string" ||
        !(await manageBoard(id, user, "edit", {
          title: parsed.data.title,
          description: parsed.data.description ?? "",
        }))
      )
        return "Board unavailable.";
    } else {
      if (typeof id !== "string") return "Board unavailable.";
      if (op === "star" || op === "unstar")
        await setPreference(id, user, { isStarred: op === "star" });
      else if (op === "duplicate") {
        const copy = await duplicateBoard(id, user);
        if (!copy) return "Board unavailable.";
        destination = "/boards/" + copy.id;
      } else if (op === "archive" || op === "restore" || op === "delete") {
        if (!(await manageBoard(id, user, op))) return "Board unavailable.";
        if (op === "delete" || op === "archive") destination = "/";
      } else return "Unknown action.";
    }
  } catch {
    return "The change could not be saved. Refresh and try again.";
  }
  revalidatePath("/");
  if (typeof id === "string")
    revalidatePath("/boards/" + encodeURIComponent(id));
  if (destination) redirect(destination);
  return "";
}
export async function recordVisit(boardId: string) {
  const user = await actor();
  if (typeof boardId !== "string") return;
  await setPreference(boardId, user, { lastViewedAt: new Date() });
  revalidatePath("/");
}
