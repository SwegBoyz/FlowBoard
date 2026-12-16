import { createHash } from "node:crypto";
import bcrypt from "bcryptjs";

// Only the test runner's in-memory PGlite instance is accepted here.
export async function seedLargeBoard(db) {
  const hash = await bcrypt.hash(
    createHash("sha256").update("large-board-fixture").digest("base64"),
    12,
  );
  await db.transaction(async (tx) => {
    await tx.query(
      'INSERT INTO "User" (id,email,"passwordHash","updatedAt") VALUES ($1,$2,$3,now())',
      ["scale-owner", "scale@example.test", hash],
    );
    await tx.exec(`INSERT INTO "Board"(id,title,"updatedAt") VALUES ('scale','Scale fixture',now());
 INSERT INTO "BoardMember" ("boardId","userId",role) VALUES ('scale','scale-owner','OWNER');
 INSERT INTO "List"(id,"boardId",title,position,"updatedAt") SELECT 'scale-list-'||n,'scale','Lane '||n,n,now() FROM generate_series(1,3)n;
 INSERT INTO "Card"(id,"boardId","listId",title,description,position,"updatedAt") SELECT 'scale-card-'||n,'scale','scale-list-'||(1+(n-1)/200),'Task '||n,'Description '||n,n,now() FROM generate_series(1,600)n;`);
  });
}
