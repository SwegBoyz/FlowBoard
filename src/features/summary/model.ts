import { z } from "zod";
const refs = z.array(z.string()).max(3);
export const decision = z.strictObject({
  health: z.enum(["ON_TRACK", "AT_RISK", "CRITICAL"]),
  executive: refs.min(1),
  progress: refs.min(1),
  milestones: refs,
  priorities: refs,
  risks: refs,
  blockers: refs,
  workload: refs,
  actions: refs,
  week: refs,
});
export type Decision = z.infer<typeof decision>;
export const headings = {
  executive: "Executive summary",
  progress: "Progress overview",
  milestones: "Completed milestones",
  priorities: "Current priorities",
  risks: "Overdue and at-risk work",
  blockers: "Potential blockers",
  workload: "Workload observations",
  actions: "Recommended actions",
  week: "Priorities for the coming week",
} as const;
export type Section = keyof typeof headings;
export const sections = Object.keys(headings) as Section[];
export const savedReport = z.strictObject({
  health: decision.shape.health,
  completion: z.number().min(0).max(100),
  sections: z
    .array(
      z.strictObject({
        key: z.enum(sections as [Section, ...Section[]]),
        lines: z.array(z.string().max(900)).max(3),
      }),
    )
    .length(sections.length),
});
export type Report = z.infer<typeof savedReport>;
