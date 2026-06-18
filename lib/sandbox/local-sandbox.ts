import { checkGeneratedFiles } from "@/lib/agent/checker";
import type { CheckResult, GeneratedGameFile } from "@/lib/agent/types";
import type { SandboxService } from "@/lib/sandbox/types";

export class LocalSandboxService implements SandboxService {
  async test(files: GeneratedGameFile[]): Promise<CheckResult> {
    return checkGeneratedFiles(files);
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
