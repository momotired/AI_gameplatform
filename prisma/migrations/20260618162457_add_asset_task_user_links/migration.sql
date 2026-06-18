-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_Asset" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT NOT NULL,
    "gameId" TEXT,
    "taskId" TEXT,
    "type" TEXT NOT NULL,
    "url" TEXT NOT NULL,
    "filename" TEXT,
    "mimeType" TEXT,
    "size" INTEGER,
    "metadata" TEXT NOT NULL DEFAULT '{}',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Asset_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "Asset_gameId_fkey" FOREIGN KEY ("gameId") REFERENCES "Game" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "Asset_taskId_fkey" FOREIGN KEY ("taskId") REFERENCES "GenerationTask" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);
INSERT INTO "new_Asset" ("createdAt", "filename", "gameId", "id", "metadata", "mimeType", "size", "type", "url", "userId")
SELECT
  "Asset"."createdAt",
  "Asset"."filename",
  "Asset"."gameId",
  "Asset"."id",
  "Asset"."metadata",
  "Asset"."mimeType",
  "Asset"."size",
  "Asset"."type",
  "Asset"."url",
  COALESCE(
    (SELECT "creatorId" FROM "Game" WHERE "Game"."id" = "Asset"."gameId"),
    (SELECT "id" FROM "User" ORDER BY "createdAt" ASC LIMIT 1)
  )
FROM "Asset"
WHERE COALESCE(
  (SELECT "creatorId" FROM "Game" WHERE "Game"."id" = "Asset"."gameId"),
  (SELECT "id" FROM "User" ORDER BY "createdAt" ASC LIMIT 1)
) IS NOT NULL;
DROP TABLE "Asset";
ALTER TABLE "new_Asset" RENAME TO "Asset";
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;
