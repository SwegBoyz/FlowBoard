"use server";
import { auth } from "@/auth";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { ZodError } from "zod";
import { mutateCard, scope } from "@/server/services/cards";
import { BoardWriteError } from "@/server/services/board-write";
export async function cardAction(_: string, form: FormData) {
  const user = (await auth())?.user?.id;
  if (!user) redirect("/login");
  const input = Object.fromEntries(form);
  const parsed = scope.safeParse(input);
  if (!parsed.success) return "Card location is invalid.";
  try {
    await mutateCard(user, input);
  } catch (error) {
    if (error instanceof ZodError)
      return "Check the required fields, dates, and text lengths.";
    return error instanceof BoardWriteError
      ? error.message
      : "Unable to save the card. Refresh and try again.";
  }
  const path = "/boards/" + encodeURIComponent(parsed.data.boardId);
  revalidatePath(path);
  if (input.op === "delete") redirect(path);
  return "";
}
