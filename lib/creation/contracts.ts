import type {
  AgentAssetMetadata,
  GeneratedGameFile,
  PlannedGameSpec,
  RuntimeReport as AgentRuntimeReport,
} from "@/lib/agent/types";
import type { TaskLogEntry } from "@/lib/task-logs";

export type TaskType = "create" | "edit";

export type AssetAnalysis = NonNullable<AgentAssetMetadata["analysis"]>;

export type GameSpec = {
  title: string;
  prompt: string;
  genre?: string;
  style?: string;
  taskType: TaskType;
  gameId?: string;
  versionId?: string;
  existingFiles?: GeneratedGameFile[];
  assets: AgentAssetMetadata[];
  plannedSpec?: PlannedGameSpec;
};

export type GameManifest = {
  title: string;
  genre: string;
  style?: string;
  entry: string;
  description?: string;
  assets?: Array<{
    role?: string;
    path: string;
    sourceAssetId?: string;
  }>;
  [key: string]: unknown;
};

export type RuntimeReport = AgentRuntimeReport;

export type TaskLogEvent = TaskLogEntry;

export type GenerationRequest = {
  taskId: string;
  userId: string;
  spec: GameSpec;
};

export type GenerationResult = {
  success: boolean;
  description: string;
  bundleUrl?: string;
  bundleKey?: string;
  manifestUrl?: string;
  manifestKey?: string;
  gameSpecUrl?: string;
  gameSpecKey?: string;
  editSpecUrl?: string;
  editSpecKey?: string;
  storageProvider?: string;
  manifest?: GameManifest;
  plannedSpec?: PlannedGameSpec;
  runtimeReport?: RuntimeReport;
  logs: TaskLogEvent[];
  generatedFiles: GeneratedGameFile[];
  errorMessage?: string;
  errorCategory?: string;
  failedNode?: string;
  fixAttempts?: number;
  retryAvailable?: boolean;
};
