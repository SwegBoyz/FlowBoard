"use server";
import { auth } from "@/auth";
import { revalidatePath } from "next/cache";
import { generateSummary, SummaryError } from "@/server/summary/service";
import { PermissionError } from "@/server/services/permission";
export async function requestSummary(boardId: string) {
  const actor = (await auth())?.user?.id;
  if (!actor || typeof boardId !== "string" || boardId.length > 255)
    return { error: "Sign in to an available board." };
  try {
    const result = await generateSummary(actor, boardId);
    revalidatePath("/boards/" + encodeURIComponent(boardId) + "/summary");
    return result;
  } catch (e) {
    return {
      error:
        e instanceof SummaryError || e instanceof PermissionError
          ? e.message
          : "AI could not produce a verified summary. You can use the standard project overview or try again.",
    };
  }
}
