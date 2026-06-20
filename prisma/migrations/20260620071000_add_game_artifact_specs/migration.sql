ALTER TABLE "Game" ADD COLUMN "gameSpecUrl" TEXT;
ALTER TABLE "Game" ADD COLUMN "gameSpecKey" TEXT;
ALTER TABLE "Game" ADD COLUMN "editSpecUrl" TEXT;
ALTER TABLE "Game" ADD COLUMN "editSpecKey" TEXT;

ALTER TABLE "GameVersion" ADD COLUMN "gameSpecUrl" TEXT;
ALTER TABLE "GameVersion" ADD COLUMN "gameSpecKey" TEXT;
ALTER TABLE "GameVersion" ADD COLUMN "editSpecUrl" TEXT;
ALTER TABLE "GameVersion" ADD COLUMN "editSpecKey" TEXT;

ALTER TABLE "GenerationTask" ADD COLUMN "gameSpecUrl" TEXT;
ALTER TABLE "GenerationTask" ADD COLUMN "gameSpecKey" TEXT;
ALTER TABLE "GenerationTask" ADD COLUMN "editSpecUrl" TEXT;
ALTER TABLE "GenerationTask" ADD COLUMN "editSpecKey" TEXT;
