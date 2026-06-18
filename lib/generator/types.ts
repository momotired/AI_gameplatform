export type GenerateGameInput = {
  title: string;
  prompt: string;
  genre: string;
  style: string;
  creatorId: string;
};

export type GenerateGameResult = {
  bundleUrl: string;
  manifestUrl: string;
  sourceType: "seed" | "generated" | "remix";
  logs: string[];
};

export interface GameGenerator {
  generate(input: GenerateGameInput): Promise<GenerateGameResult>;
}
