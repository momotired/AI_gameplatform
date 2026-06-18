export type GenerateGameInput = {
  title: string;
  prompt: string;
  genre: string;
  style: string;
  creatorId: string;
};

export type GenerateGameResult = {
  bundleUrl: string;
  bundleKey: string;
  manifestUrl: string;
  manifestKey: string;
  storageProvider: string;
  sourceType: "seed" | "generated" | "remix";
  logs: string[];
};

export interface GameGenerator {
  generate(input: GenerateGameInput): Promise<GenerateGameResult>;
}
