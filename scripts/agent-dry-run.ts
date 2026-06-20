import { AgentCoordinator } from "@/lib/creation";
import { createMockGenerationRequest, type FailureCase, MemoryTaskLogger, MockLLMProvider, MockSandboxRunner, MockStorageService } from "@/lib/agent/test-harness";

async function main() {
  const failureCase = readArg("--failure") as FailureCase | undefined;
  const prompt = readArg("--prompt") ?? "Create a playable neon dodge game with score, restart, and visible first render.";
  const logger = new MemoryTaskLogger();
  const result = await AgentCoordinator.run(
    createMockGenerationRequest({ prompt }),
    {
      llm: new MockLLMProvider(failureCase ?? "none"),
      storage: new MockStorageService(),
      sandbox: new MockSandboxRunner(),
      logger,
      allowTemplateFallback: false,
    },
  );

  console.log(JSON.stringify({
    success: result.success,
    bundleUrl: result.bundleUrl,
    manifestUrl: result.manifestUrl,
    gameSpecUrl: result.gameSpecUrl,
    editSpecUrl: result.editSpecUrl,
    errorMessage: result.errorMessage,
    logs: logger.logs,
  }, null, 2));
  process.exit(result.success ? 0 : 1);
}

function readArg(name: string) {
  const index = process.argv.indexOf(name);
  return index >= 0 ? process.argv[index + 1] : undefined;
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
