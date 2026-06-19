import type { CheckResult, GeneratedGameFile } from "@/lib/agent/types";

export interface SandboxService {
  test(files: GeneratedGameFile[], tempDir?: string): Promise<CheckResult>;
}
