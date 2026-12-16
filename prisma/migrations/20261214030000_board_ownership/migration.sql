-- Ambiguous legacy ownership requires an explicit administrator decision.
DO $$ BEGIN
 IF EXISTS (SELECT b.id FROM "Board" b LEFT JOIN "BoardMember" m ON b.id=m."boardId" AND m.role='OWNER' GROUP BY b.id HAVING count(m."userId") <> 1) THEN
   RAISE EXCEPTION 'Each existing board must have exactly one owner before migrating';
 END IF;
END $$;

CREATE UNIQUE INDEX "BoardMember_single_owner" ON "BoardMember" ("boardId") WHERE role='OWNER';
ALTER TABLE "Invitation" ADD CONSTRAINT "Invitation_collaborator_role" CHECK (role <> 'OWNER');

-- Deferred checks allow board creation and the two halves of a transfer to
-- occur in one transaction. Deleting a board may cascade all memberships.
CREATE FUNCTION flowboard_require_owner() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE board_key text;
BEGIN
 IF TG_TABLE_NAME='Board' THEN board_key := NEW.id;
 ELSE board_key := OLD."boardId"; END IF;
 IF EXISTS (SELECT FROM "Board" WHERE id=board_key)
 AND NOT EXISTS (SELECT FROM "BoardMember" WHERE "boardId"=board_key AND role='OWNER') THEN
   RAISE EXCEPTION 'Board requires an owner' USING ERRCODE='23514';
 END IF;
 RETURN NULL;
END $$;
CREATE CONSTRAINT TRIGGER board_owner_on_create AFTER INSERT ON "Board"
 DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION flowboard_require_owner();
CREATE CONSTRAINT TRIGGER board_owner_on_change AFTER UPDATE OR DELETE ON "BoardMember"
 DEFERRABLE INITIALLY DEFERRED FOR EACH ROW WHEN (OLD.role='OWNER') EXECUTE FUNCTION flowboard_require_owner();
