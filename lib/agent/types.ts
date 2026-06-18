export type AgentGameInput = {
  taskId: string;
  userId: string;
  title: string;
  prompt: string;
  genre: string;
  style: string;
  taskType?: "create" | "edit";
  gameId?: string;
  versionId?: string;
  existingFiles?: GeneratedGameFile[];
  assets?: AgentAssetMetadata[];
};

export type AgentAssetMetadata = {
  id: string;
  filename: string | null;
  mimeType: string | null;
  size: number | null;
  type: string;
  url: string;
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
};

export type TaskPayload = {
  title: string;
  prompt: string;
  genre: string;
  style: string;
  taskType?: "create" | "edit";
  gameId?: string;
  versionId?: string;
  instruction?: string;
  assetIds?: string[];
  assets?: AgentAssetMetadata[];
};
