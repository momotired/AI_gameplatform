import { startGeneration } from "@/lib/platform/generation";

async function main() {
  const taskId = readArg("--taskId") ?? readArg("--runId");
  if (!taskId) {
    throw new Error("Usage: npm run agent:replay -- --taskId <taskId>");
  }
  await startGeneration(taskId);
  console.log(`Replay completed for ${taskId}`);
}

function readArg(name: string) {
  const index = process.argv.indexOf(name);
  return index >= 0 ? process.argv[index + 1] : undefined;
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
