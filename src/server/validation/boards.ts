import { templateNames } from "@/features/boards/templates";
import { z } from "zod";

export const createBoardSchema = z.strictObject({
  template: z.enum(templateNames).default("Empty Board"),
  title: z.string().trim().min(1).max(160),
  description: z.string().trim().max(10_000).optional(),
  background: z.string().trim().min(1).max(255).optional(),
});
