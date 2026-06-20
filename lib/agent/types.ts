export type AgentGameInput = {
  taskId: string;
  userId: string;
  title: string;
  prompt: string;
  genre?: string;
  style?: string;
  taskType?: "create" | "edit";
  gameId?: string;
  versionId?: string;
  existingFiles?: GeneratedGameFile[];
  assets?: AgentAssetMetadata[];
  gameSpec?: PlannedGameSpec;
};

export type PlannedGameSpec = GameSpecV1;

export type AgentAssetMetadata = {
  id: string;
  filename: string | null;
  mimeType: string | null;
  size: number | null;
  type: string;
  url: string;
  storageKey?: string | null;
  storageProvider?: string | null;
  status?: string | null;
  bundlePath?: string | null;
  analysis?: {
    summary: string;
    tags: string[];
    metadata: Record<string, unknown>;
    semantic: Record<string, unknown>;
    possibleUsage: string[];
  } | null;
};

export type GeneratedGameFile = {
  path: string;
  content: string;
};

export type GeneratedGameBundle = {
  description: string;
  files: GeneratedGameFile[];
  logs: string[];
};

export type CheckResult = {
  ok: boolean;
  errors: string[];
  runtimeReport?: RuntimeReport;
};

export type RuntimeLogEntry = {
  type: "log" | "warning" | "error" | "pageerror" | "requestfailed" | "event";
  message: string;
  url?: string;
};

export type RuntimeReport = {
  ok: boolean;
  events: string[];
  console: RuntimeLogEntry[];
  pageErrors: string[];
  failedRequests: Array<{ url: string; failure: string }>;
  missingEvents: string[];
  screenshotPath?: string;
  screenshotDataUrl?: string;
  pixelSample: {
    isBlank: boolean;
    averageBrightness: number;
    uniqueColors: number;
  };
  errors: string[];
};

export type TaskPayload = {
  title: string;
  prompt: string;
  genre?: string;
  style?: string;
  taskType?: "create" | "edit";
  gameId?: string;
  versionId?: string;
  instruction?: string;
  assetIds?: string[];
  assets?: AgentAssetMetadata[];
};
import type { GameSpecV1 } from "@/lib/contracts/game-spec";
