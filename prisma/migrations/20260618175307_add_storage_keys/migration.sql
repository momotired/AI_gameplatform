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
    "storageKey" TEXT,
    "storageProvider" TEXT NOT NULL DEFAULT 'local',
    "filename" TEXT,
    "mimeType" TEXT,
    "size" INTEGER,
    "metadata" TEXT NOT NULL DEFAULT '{}',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Asset_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "Asset_gameId_fkey" FOREIGN KEY ("gameId") REFERENCES "Game" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "Asset_taskId_fkey" FOREIGN KEY ("taskId") REFERENCES "GenerationTask" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);
INSERT INTO "new_Asset" ("createdAt", "filename", "gameId", "id", "metadata", "mimeType", "size", "taskId", "type", "url", "userId", "storageKey", "storageProvider")
SELECT
  "createdAt",
  "filename",
  "gameId",
  "id",
  "metadata",
  "mimeType",
  "size",
  "taskId",
  "type",
  "url",
  "userId",
  CASE
    WHEN "url" LIKE '/storage/%' THEN substr("url", length('/storage/') + 1)
    ELSE NULL
  END,
  'local'
FROM "Asset";
DROP TABLE "Asset";
ALTER TABLE "new_Asset" RENAME TO "Asset";
CREATE TABLE "new_Game" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "creatorId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "prompt" TEXT,
    "genre" TEXT NOT NULL,
    "style" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'draft',
    "coverUrl" TEXT,
    "bundleUrl" TEXT,
    "bundleKey" TEXT,
    "manifestUrl" TEXT,
    "manifestKey" TEXT,
    "storageProvider" TEXT NOT NULL DEFAULT 'local',
    "sourceType" TEXT NOT NULL DEFAULT 'seed',
    "tags" TEXT NOT NULL DEFAULT '[]',
    "parentGameId" TEXT,
    "currentVersionId" TEXT,
    "playCount" INTEGER NOT NULL DEFAULT 0,
    "publishedAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "Game_creatorId_fkey" FOREIGN KEY ("creatorId") REFERENCES "User" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "Game_parentGameId_fkey" FOREIGN KEY ("parentGameId") REFERENCES "Game" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "Game_currentVersionId_fkey" FOREIGN KEY ("currentVersionId") REFERENCES "GameVersion" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);
INSERT INTO "new_Game" ("bundleUrl", "coverUrl", "createdAt", "creatorId", "currentVersionId", "description", "genre", "id", "manifestUrl", "parentGameId", "playCount", "prompt", "publishedAt", "sourceType", "status", "style", "tags", "title", "updatedAt", "bundleKey", "manifestKey", "storageProvider")
SELECT
  "bundleUrl",
  "coverUrl",
  "createdAt",
  "creatorId",
  "currentVersionId",
  "description",
  "genre",
  "id",
  "manifestUrl",
  "parentGameId",
  "playCount",
  "prompt",
  "publishedAt",
  "sourceType",
  "status",
  "style",
  "tags",
  "title",
  "updatedAt",
  CASE
    WHEN "bundleUrl" LIKE '/storage/%' THEN substr("bundleUrl", length('/storage/') + 1)
    ELSE NULL
  END,
  CASE
    WHEN "manifestUrl" LIKE '/storage/%' THEN substr("manifestUrl", length('/storage/') + 1)
    ELSE NULL
  END,
  'local'
FROM "Game";
DROP TABLE "Game";
ALTER TABLE "new_Game" RENAME TO "Game";
CREATE TABLE "new_GameVersion" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "gameId" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "title" TEXT NOT NULL,
    "prompt" TEXT,
    "bundleUrl" TEXT,
    "bundleKey" TEXT,
    "manifestUrl" TEXT,
    "manifestKey" TEXT,
    "storageProvider" TEXT NOT NULL DEFAULT 'local',
    "sourceType" TEXT NOT NULL DEFAULT 'seed',
    "notes" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "GameVersion_gameId_fkey" FOREIGN KEY ("gameId") REFERENCES "Game" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
INSERT INTO "new_GameVersion" ("bundleUrl", "createdAt", "gameId", "id", "manifestUrl", "notes", "prompt", "sourceType", "title", "version", "bundleKey", "manifestKey", "storageProvider")
SELECT
  "bundleUrl",
  "createdAt",
  "gameId",
  "id",
  "manifestUrl",
  "notes",
  "prompt",
  "sourceType",
  "title",
  "version",
  CASE
    WHEN "bundleUrl" LIKE '/storage/%' THEN substr("bundleUrl", length('/storage/') + 1)
    ELSE NULL
  END,
  CASE
    WHEN "manifestUrl" LIKE '/storage/%' THEN substr("manifestUrl", length('/storage/') + 1)
    ELSE NULL
  END,
  'local'
FROM "GameVersion";
DROP TABLE "GameVersion";
ALTER TABLE "new_GameVersion" RENAME TO "GameVersion";
CREATE UNIQUE INDEX "GameVersion_gameId_version_key" ON "GameVersion"("gameId", "version");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;

-- Add object storage metadata to GenerationTask without rewriting the table.
ALTER TABLE "GenerationTask" ADD COLUMN "bundleKey" TEXT;
ALTER TABLE "GenerationTask" ADD COLUMN "manifestKey" TEXT;
ALTER TABLE "GenerationTask" ADD COLUMN "storageProvider" TEXT NOT NULL DEFAULT 'local';
UPDATE "GenerationTask"
SET
  "bundleKey" = CASE
    WHEN "bundleUrl" LIKE '/storage/%' THEN substr("bundleUrl", length('/storage/') + 1)
    ELSE NULL
  END,
  "manifestKey" = CASE
    WHEN "manifestUrl" LIKE '/storage/%' THEN substr("manifestUrl", length('/storage/') + 1)
    ELSE NULL
  END,
  "storageProvider" = 'local';
