import type { Prisma } from "@prisma/client";
import { AudioAnalyzer } from "@/lib/assets/audio-analyzer";
import { ImageAnalyzer } from "@/lib/assets/image-analyzer";
import type { AnalyzableAsset, AssetAnalysisResult, AssetAnalyzer } from "@/lib/assets/types";
import { VideoAnalyzer } from "@/lib/assets/video-analyzer";
import { prisma } from "@/lib/db";

export type { AnalyzableAsset, AssetAnalysisResult, AssetAnalyzer } from "@/lib/assets/types";

const analyzers: Record<string, AssetAnalyzer> = {
  image: new ImageAnalyzer(),
  audio: new AudioAnalyzer(),
  video: new VideoAnalyzer(),
};

export async function analyzeAsset(assetId: string) {
  const asset = await prisma.asset.findUnique({
    where: { id: assetId },
    select: {
      id: true,
      type: true,
      url: true,
      storageKey: true,
      storageProvider: true,
      filename: true,
      mimeType: true,
      size: true,
    },
  });

  if (!asset) {
    throw new Error("Asset not found.");
  }

  await prisma.asset.update({
    where: { id: asset.id },
    data: { status: "analyzing" },
  });

  try {
    const result = await getAnalyzer(asset.type).analyze(asset);
    await saveAnalysis(asset, result);
    await prisma.asset.update({
      where: { id: asset.id },
      data: { status: "ready" },
    });
    return result;
  } catch (error) {
    const fallback = fallbackAnalysis(asset, error);
    await saveAnalysis(asset, fallback);
    await prisma.asset.update({
      where: { id: asset.id },
      data: { status: "ready" },
    });
    return fallback;
  }
}

export async function analyzeTaskAssets(taskId: string) {
  const assets = await prisma.asset.findMany({
    where: { taskId },
    select: {
      id: true,
      status: true,
    },
    orderBy: { createdAt: "asc" },
  });

  const results = [];
  for (const asset of assets) {
    if (asset.status === "ready") {
      results.push(asset.id);
      continue;
    }
    await analyzeAsset(asset.id);
    results.push(asset.id);
  }
  return results.length;
}

function getAnalyzer(type: string): AssetAnalyzer {
  return analyzers[type] ?? {
    async analyze(asset: AnalyzableAsset) {
      return fallbackAnalysis(asset);
    },
  };
}

async function saveAnalysis(asset: AnalyzableAsset, result: AssetAnalysisResult) {
  await prisma.assetAnalysis.upsert({
    where: { assetId: asset.id },
    create: serializeAnalysis(asset.id, asset.type, result),
    update: serializeAnalysis(asset.id, asset.type, result),
  });
}

function serializeAnalysis(assetId: string, kind: string, result: AssetAnalysisResult): Prisma.AssetAnalysisCreateInput & Prisma.AssetAnalysisUpdateInput {
  return {
    asset: { connect: { id: assetId } },
    kind,
    summary: result.summary,
    tags: JSON.stringify(result.tags),
    metadata: JSON.stringify(result.metadata),
    semantic: JSON.stringify({
      ...result.semantic,
      possibleUsage: result.possibleUsage,
    }),
    rawOutput: result.rawOutput,
  };
}

function fallbackAnalysis(asset: AnalyzableAsset, error?: unknown): AssetAnalysisResult {
  const usage = asset.type === "audio"
    ? ["sound_effect", "background_music", "reference"]
    : asset.type === "image"
      ? ["player_sprite", "background", "reference"]
      : asset.type === "video"
        ? ["background", "reference"]
        : ["reference"];
  return {
    summary: `${asset.filename ?? asset.id} fallback ${asset.type} metadata analysis.`,
    tags: [asset.type, "fallback"],
    metadata: {
      filename: asset.filename,
      mimeType: asset.mimeType,
      size: asset.size,
      error: error instanceof Error ? error.message : undefined,
    },
    semantic: {
      possibleUsage: usage,
    },
    possibleUsage: usage,
    rawOutput: error instanceof Error ? error.message : undefined,
  };
}
