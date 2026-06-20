import { runGeneration } from "@/lib/agent/runner";
import type { GenerationDependencies, GenerationRequest, GenerationResult } from "@/lib/creation";

export type AgentCoordinatorRunOptions = {
  request: GenerationRequest;
  dependencies: GenerationDependencies;
};

export class AgentCoordinator {
  static async run(request: GenerationRequest, dependencies: GenerationDependencies): Promise<GenerationResult> {
    const coordinator = new AgentCoordinator(dependencies);
    return coordinator.run(request);
  }

  constructor(private readonly dependencies: GenerationDependencies) {}

  async run(request: GenerationRequest): Promise<GenerationResult> {
    await this.dependencies.logger.event("coordinator", "AgentCoordinator started role-based generation workflow.", "info", {
      taskId: request.taskId,
      taskType: request.spec.taskType,
      roles: [
        "Brainstorm Agent",
        "Asset Agent",
        "Game Designer Agent",
        "Code Agent",
        "Test Agent",
        "Fixer Agent",
        "Publisher Agent",
      ],
    });

    const result = await runGeneration(request, this.dependencies);

    await this.dependencies.logger.event(
      "coordinator",
      result.success ? "AgentCoordinator completed generation workflow." : "AgentCoordinator failed generation workflow.",
      result.success ? "info" : "error",
      {
        bundleUrl: result.bundleUrl,
        manifestUrl: result.manifestUrl,
        errorMessage: result.errorMessage,
      },
    );

    return result;
  }
}
