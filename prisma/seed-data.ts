import type { CardPriority } from "../src/generated/prisma/enums.ts";

type SampleCard = {
  title: string;
  description: string;
  priority: CardPriority;
  dueInDays?: number;
  startedInDays?: number;
  completedInDays?: number;
};

type SampleList = {
  title: string;
  completesCards?: boolean;
  cards: SampleCard[];
};

export const sampleLists: SampleList[] = [
  {
    title: "Backlog",
    cards: [
      {
        title: "Evaluate import formats for existing project boards",
        description:
          "Compare CSV and JSON for preserving labels, assignees, and due dates during an import.",
        priority: "LOW",
      },
      {
        title: "Draft the data retention policy",
        description:
          "Identify which records can be deleted, which must be retained, and how restoration will work.",
        priority: "MEDIUM",
        dueInDays: 18,
      },
      {
        title: "Prototype email notification preferences",
        description:
          "Sketch per-board controls for mentions, assignments, and due-date reminders.",
        priority: "LOW",
        dueInDays: 24,
      },
      {
        title: "Document the API versioning approach",
        description:
          "Define how clients will learn about breaking changes and sunset dates.",
        priority: "MEDIUM",
        dueInDays: 21,
      },
    ],
  },
  {
    title: "To Do",
    cards: [
      {
        title: "Exercise backup restoration in staging",
        description:
          "Restore a recent backup and document recovery time and data loss against the launch targets.",
        priority: "HIGH",
        dueInDays: 8,
      },
      {
        title: "Write an incident response runbook",
        description:
          "Document the on-call handoff, escalation contacts, and rollback steps for the launch window.",
        priority: "MEDIUM",
        dueInDays: 11,
      },
      {
        title: "Verify connection pool behavior at peak load",
        description:
          "Load-test staging and check for connection starvation and slow queries.",
        priority: "HIGH",
        dueInDays: 7,
      },
      {
        title: "Prepare the launch-day support checklist",
        description:
          "List the checks support can run before escalating a customer report.",
        priority: "LOW",
        dueInDays: 12,
      },
    ],
  },
  {
    title: "In Progress",
    cards: [
      {
        title: "Finalize board ownership rules",
        description:
          "Agree on transfer and member removal behavior, including how to prevent an ownerless board.",
        priority: "URGENT",
        startedInDays: -5,
        dueInDays: 2,
      },
      {
        title: "Add a staging data reset workflow",
        description:
          "Create a repeatable reset procedure that keeps shared test credentials out of the repository.",
        priority: "HIGH",
        startedInDays: -3,
        dueInDays: 4,
      },
      {
        title: "Audit keyboard navigation in the app shell",
        description:
          "Check tab order, sidebar focus restoration, and the skip link at mobile and desktop widths.",
        priority: "MEDIUM",
        startedInDays: -4,
        dueInDays: -1,
      },
      {
        title: "Measure production bundle size",
        description:
          "Record route bundle sizes and investigate any dependencies loaded during dashboard rendering.",
        priority: "LOW",
        startedInDays: -1,
        dueInDays: 5,
      },
    ],
  },
  {
    title: "In Review",
    cards: [
      {
        title: "Review initial PostgreSQL migration",
        description:
          "Verify composite keys, deletion behavior, and the indexes used by the board view.",
        priority: "HIGH",
        startedInDays: -6,
        dueInDays: 1,
      },
      {
        title: "Review light and dark contrast",
        description:
          "Validate text contrast and focus indicators against the palette in both themes.",
        priority: "MEDIUM",
        startedInDays: -5,
        dueInDays: 3,
      },
      {
        title: "Review production environment setup",
        description:
          "Confirm the deployment injects the correct database URL and keeps secrets out of build logs.",
        priority: "HIGH",
        startedInDays: -7,
        dueInDays: 0,
      },
    ],
  },
  {
    title: "Done",
    completesCards: true,
    cards: [
      {
        title: "Set up the App Router and shared layout",
        description: "Add the dashboard route and responsive navigation shell.",
        priority: "MEDIUM",
        startedInDays: -18,
        dueInDays: -14,
        completedInDays: -14,
      },
      {
        title: "Pin the application toolchain",
        description:
          "Lock dependency versions and verify installation from a fresh checkout.",
        priority: "HIGH",
        startedInDays: -15,
        dueInDays: -10,
        completedInDays: -11,
      },
      {
        title: "Confirm PostgreSQL driver connectivity",
        description:
          "Run a read-only query through the Prisma adapter and document local configuration.",
        priority: "MEDIUM",
        startedInDays: -12,
        dueInDays: -8,
        completedInDays: -9,
      },
    ],
  },
];
