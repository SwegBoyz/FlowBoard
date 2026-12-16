"use server";
import { auth } from "@/auth";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { ListError, listOperation, mutateList } from "@/server/services/lists";
export async function listAction(_: string, form: FormData) {
  const user = (await auth())?.user?.id;
  if (!user) redirect("/login");
  const op = listOperation.safeParse(form.get("operation")),
    board = form.get("boardId"),
    list = form.get("listId");
  if (!op.success || typeof board !== "string") return "Invalid list action.";
  if (op.data === "delete" && form.get("confirm") !== "yes")
    return "Confirm permanent deletion first.";
  try {
    await mutateList(
      user,
      board,
      typeof list === "string" ? list : "",
      op.data,
      form.get("title"),
    );
  } catch (error) {
    return error instanceof ListError
      ? error.message
      : "Unable to save the change. Refresh and try again.";
  }
  revalidatePath("/boards/" + encodeURIComponent(board));
  revalidatePath("/");
  return "";
}
