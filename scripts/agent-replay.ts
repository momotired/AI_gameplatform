import { startGeneration } from "@/lib/platform/generation";
import { prisma } from "@/lib/db";

async function main() {
  const taskId = readArg("--taskId") ?? readArg("--runId");
  if (!taskId) {
    throw new Error("Usage: npm run agent:replay -- --taskId <taskId>");
  }
  await startGeneration(taskId);
  const task = await prisma.generationTask.findUnique({
    where: { id: taskId },
    select: {
      id: true,
      status: true,
      currentStep: true,
      errorCategory: true,
      failedNode: true,
      attemptCount: true,
      retryAvailable: true,
      bundleUrl: true,
      manifestUrl: true,
      gameSpecUrl: true,
      editSpecUrl: true,
    },
  });
  console.log(JSON.stringify({ replayedTask: task }, null, 2));
}

function readArg(name: string) {
  const index = process.argv.indexOf(name);
  return index >= 0 ? process.argv[index + 1] : undefined;
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
