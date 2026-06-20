import { AgentCoordinator } from "@/lib/creation";
import { createMockGenerationRequest, type FailureCase, MemoryTaskLogger, MockLLMProvider, MockSandboxRunner, MockStorageService } from "@/lib/agent/test-harness";

const cases: FailureCase[] = [
  "js-syntax",
  "missing-manifest",
  "resource-404",
  "missing-first-render",
  "black-screen",
  "security",
];

async function main() {
  const results = [];
  for (const failureCase of cases) {
    const logger = new MemoryTaskLogger();
    const result = await AgentCoordinator.run(
      createMockGenerationRequest({ title: `Failure Case ${failureCase}` }),
      {
        llm: new MockLLMProvider(failureCase),
        storage: new MockStorageService(),
        sandbox: new MockSandboxRunner(),
        logger,
        allowTemplateFallback: false,
      },
    );
    const fixAttempts = logger.logs.filter((log) => log.stage === "fixFiles" || log.message.includes("automatic fix")).length;
    results.push({ failureCase, success: result.success, fixAttempts, errorMessage: result.errorMessage });
    if (!result.success || fixAttempts === 0) {
      console.error(JSON.stringify({ failureCase, result, logs: logger.logs }, null, 2));
      throw new Error(`Failure injection did not recover: ${failureCase}`);
    }
  }

  console.log(JSON.stringify(results, null, 2));
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
