export type AgentGameInput = {
  taskId: string;
  userId: string;
  title: string;
  prompt: string;
  genre: string;
  style: string;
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
