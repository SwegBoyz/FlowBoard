export const templates = {
  "Empty Board": [],
  "Software Development": [
    "Backlog",
    "To Do",
    "In Progress",
    "In Review",
    "Done",
  ],
  "Personal Productivity": ["Inbox", "Next", "In Progress", "Done"],
  "Marketing Campaign": ["Ideas", "Planned", "In Production", "Published"],
  "Academic Project": ["Research", "Drafting", "Review", "Submitted"],
  "Sprint Planning": [
    "Product Backlog",
    "Sprint Backlog",
    "In Progress",
    "Review",
    "Done",
  ],
} as const;
export type BoardTemplate = keyof typeof templates;
export const templateNames = Object.keys(templates) as BoardTemplate[];

export const activeTemplateStages = new Set([
  "In Progress",
  "In Review",
  "Review",
  "In Production",
  "Drafting",
]);
