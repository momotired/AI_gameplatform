export type AssetAnalysisResult = {
  summary: string;
  tags: string[];
  metadata: Record<string, unknown>;
  semantic: Record<string, unknown>;
  possibleUsage: string[];
  rawOutput?: string;
};

export type AnalyzableAsset = {
  id: string;
  type: string;
  url: string;
  storageKey: string | null;
  storageProvider: string;
  filename: string | null;
  mimeType: string | null;
  size: number | null;
};

export interface AssetAnalyzer {
  analyze(asset: AnalyzableAsset): Promise<AssetAnalysisResult>;
}

export type VisionAnalysisInput = {
  mimeType: string;
  content: Buffer;
  context: string;
};
