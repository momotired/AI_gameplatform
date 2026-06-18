-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_GenerationTask" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT NOT NULL,
    "gameId" TEXT,
    "prompt" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'pending',
    "progress" INTEGER NOT NULL DEFAULT 0,
    "currentStep" TEXT,
    "logs" TEXT NOT NULL DEFAULT '[]',
    "errorMessage" TEXT,
    "attemptCount" INTEGER NOT NULL DEFAULT 0,
    "retryCount" INTEGER NOT NULL DEFAULT 0,
    "taskType" TEXT NOT NULL DEFAULT 'create',
    "bundleUrl" TEXT,
    "manifestUrl" TEXT,
    "versionId" TEXT,
    "startedAt" DATETIME,
    "finishedAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "GenerationTask_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "GenerationTask_gameId_fkey" FOREIGN KEY ("gameId") REFERENCES "Game" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "GenerationTask_versionId_fkey" FOREIGN KEY ("versionId") REFERENCES "GameVersion" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);
INSERT INTO "new_GenerationTask" ("bundleUrl", "createdAt", "errorMessage", "finishedAt", "gameId", "id", "logs", "manifestUrl", "progress", "prompt", "retryCount", "startedAt", "status", "updatedAt", "userId") SELECT "bundleUrl", "createdAt", "errorMessage", "finishedAt", "gameId", "id", "logs", "manifestUrl", "progress", "prompt", "retryCount", "startedAt", "status", "updatedAt", "userId" FROM "GenerationTask";
DROP TABLE "GenerationTask";
ALTER TABLE "new_GenerationTask" RENAME TO "GenerationTask";
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;
