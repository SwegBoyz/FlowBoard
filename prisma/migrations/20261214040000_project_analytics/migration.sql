ALTER TABLE "List" ADD COLUMN "tracksProgress" boolean NOT NULL DEFAULT false;
UPDATE "List" SET "tracksProgress" = true
WHERE NOT "completesCards" AND title IN ('In Progress','In Review','Review','In Production','Drafting');
ALTER TABLE "List" ADD CONSTRAINT "List_single_workflow_stage" CHECK (NOT ("tracksProgress" AND "completesCards"));

-- Tag the two completion messages written by the earlier activity service.
-- Preserve their timestamps and descriptions. Unrecognized records stay untouched.
UPDATE "ActivityLog" SET metadata = metadata || '{"event":"card.completed"}'::jsonb
WHERE action='UPDATED' AND "entityType"='CARD' AND
  (metadata->>'description' LIKE 'marked % complete'
   OR metadata->>'description' LIKE 'completed % by moving it into %');
