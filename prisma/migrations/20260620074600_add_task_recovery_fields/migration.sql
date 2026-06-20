-- Add failure recovery metadata for Agent task replay/debugging.
ALTER TABLE "GenerationTask" ADD COLUMN "errorCategory" TEXT;
ALTER TABLE "GenerationTask" ADD COLUMN "failedNode" TEXT;
ALTER TABLE "GenerationTask" ADD COLUMN "retryAvailable" BOOLEAN NOT NULL DEFAULT false;
