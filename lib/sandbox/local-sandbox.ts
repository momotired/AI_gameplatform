import { checkGeneratedFiles } from "@/lib/agent/checker";
import type { CheckResult, GeneratedGameFile } from "@/lib/agent/types";
import { runBrowserRuntimeProbe } from "@/lib/sandbox/browser-runtime-probe";
import type { SandboxService } from "@/lib/sandbox/types";

export class LocalSandboxService implements SandboxService {
  async test(files: GeneratedGameFile[], tempDir?: string): Promise<CheckResult> {
    const staticResult = await checkGeneratedFiles(files);
    if (!staticResult.ok || !tempDir) {
      return staticResult;
    }

    const runtimeReport = await runBrowserRuntimeProbe(tempDir);
    return {
      ok: runtimeReport.ok,
      errors: runtimeReport.errors,
      runtimeReport,
    };
  }
}

export class DockerSandboxService implements SandboxService {
  async test(): Promise<CheckResult> {
    return {
      ok: false,
      errors: ["DockerSandboxService is reserved for a future milestone."],
    };
  }
}

export class E2BSandboxService implements SandboxService {
  async test(): Promise<CheckResult> {
    return {
      ok: false,
      errors: ["E2BSandboxService is reserved for a future milestone."],
    };
  }
}
