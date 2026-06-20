import type { AgentGameInput, CheckResult, GeneratedGameBundle, GeneratedGameFile } from "@/lib/agent/types";
import type { TaskLogEvent } from "@/lib/creation/contracts";
import type { StorageService } from "@/lib/storage/types";

export type TaskProgressUpdate = {
  status?: string;
  currentStep?: string | null;
  progress?: number;
  errorMessage?: string | null;
  errorCategory?: string | null;
  failedNode?: string | null;
  retryAvailable?: boolean | null;
  attemptCount?: number;
  retryCount?: number;
  bundleUrl?: string | null;
  bundleKey?: string | null;
  manifestUrl?: string | null;
  manifestKey?: string | null;
  gameSpecUrl?: string | null;
  gameSpecKey?: string | null;
  editSpecUrl?: string | null;
  editSpecKey?: string | null;
  storageProvider?: string | null;
  gameId?: string | null;
  versionId?: string | null;
  startedAt?: Date | null;
  finishedAt?: Date | null;
};

export interface LLMProvider {
  isConfigured(): boolean;
  planGameSpec(input: AgentGameInput): Promise<NonNullable<AgentGameInput["gameSpec"]>>;
  generateGame(input: AgentGameInput, feedback?: string): Promise<GeneratedGameBundle>;
  fixGame(
    input: AgentGameInput,
    files: GeneratedGameFile[],
    errors: string[],
  ): Promise<GeneratedGameBundle>;
}

export interface SandboxRunner {
  test(files: GeneratedGameFile[], tempDir?: string): Promise<CheckResult>;
}

export interface RuntimeProbe {
  probe(tempDir: string): Promise<CheckResult>;
}

export interface TaskLogger {
  progress(update: TaskProgressUpdate, message?: string, data?: unknown): Promise<void>;
  event(stage: string, message: string, level?: TaskLogEvent["level"], data?: unknown): Promise<void>;
  entries(): Promise<TaskLogEvent[]>;
}

export type GenerationDependencies = {
  storage: StorageService;
  llm: LLMProvider;
  sandbox: SandboxRunner;
  logger: TaskLogger;
  allowTemplateFallback?: boolean;
};
