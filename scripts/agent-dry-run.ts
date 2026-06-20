import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { AgentCoordinator } from "@/lib/creation";
import { agentWorkspaceRoot } from "@/lib/agent/workspace";
import { extractNodeTraces } from "@/lib/agent/recovery";
import { createMockGenerationRequest, type FailureCase, MemoryTaskLogger, MockLLMProvider, MockSandboxRunner, MockStorageService } from "@/lib/agent/test-harness";

type FixtureSpec = {
  title?: string;
  prompt?: string;
  genre?: string;
  style?: string;
};

async function main() {
  const failureCase = readArg("--failure") as FailureCase | undefined;
  const fixture = readArg("--fixture");
  const fixtureSpec: FixtureSpec = fixture ? await readFixture(fixture) : {};
  const prompt = readArg("--prompt") ?? fixtureSpec.prompt ?? "Create a playable neon dodge game with score, restart, and visible first render.";
  const logger = new MemoryTaskLogger();
  const request = createMockGenerationRequest({ ...fixtureSpec, prompt });
  const result = await AgentCoordinator.run(
    request,
    {
      llm: new MockLLMProvider(failureCase ?? "none"),
      storage: new MockStorageService(),
      sandbox: new MockSandboxRunner(),
      logger,
      allowTemplateFallback: false,
    },
  );

  const trace = extractNodeTraces(logger.logs);
  const runtimeReport = result.runtimeReport ?? null;
  const outputDir = agentWorkspaceRoot(request.taskId);
  await mkdir(outputDir, { recursive: true });
  for (const file of result.generatedFiles) {
    const filePath = path.join(outputDir, file.path);
    await mkdir(path.dirname(filePath), { recursive: true });
    await writeFile(filePath, file.content);
  }
  await writeFile(path.join(outputDir, "trace.json"), JSON.stringify(trace, null, 2));
  await writeFile(path.join(outputDir, "runtime-report.json"), JSON.stringify(runtimeReport, null, 2));
  await writeFile(path.join(outputDir, "generation-result.json"), JSON.stringify(result, null, 2));

  console.log(JSON.stringify({
    success: result.success,
    runDir: outputDir,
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

async function readFixture(filePath: string): Promise<FixtureSpec> {
  const content = await readFile(path.resolve(filePath), "utf8");
  const parsed = JSON.parse(content) as Record<string, unknown>;
  return {
    title: typeof parsed.title === "string" ? parsed.title : undefined,
    prompt: typeof parsed.prompt === "string" ? parsed.prompt : undefined,
    genre: typeof parsed.genre === "string" ? parsed.genre : undefined,
    style: typeof parsed.style === "string" ? parsed.style : undefined,
  };
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
