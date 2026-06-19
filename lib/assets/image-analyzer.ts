import sharp from "sharp";
import { VisionAnalysisClient } from "@/lib/assets/vision-client";
import type { AnalyzableAsset, AssetAnalysisResult, AssetAnalyzer } from "@/lib/assets/types";
import { storageService } from "@/lib/storage";

export class ImageAnalyzer implements AssetAnalyzer {
  private readonly vision = new VisionAnalysisClient();

  async analyze(asset: AnalyzableAsset): Promise<AssetAnalysisResult> {
    const content = await readAssetBuffer(asset);
    const image = sharp(content);
    const metadata = await image.metadata();
    const stats = await image.stats();
    const dominantColors = stats.dominant
      ? [toHex(stats.dominant.r, stats.dominant.g, stats.dominant.b)]
      : stats.channels.slice(0, 5).map((channel) => String(Math.round(channel.mean)));

    const hasAlpha = Boolean(metadata.hasAlpha);
    const base: AssetAnalysisResult = {
      summary: "Basic metadata analysis of an uploaded image asset.",
      tags: ["image", metadata.format ?? "unknown", hasAlpha ? "transparent" : "opaque"],
      metadata: {
        width: metadata.width ?? null,
        height: metadata.height ?? null,
        format: metadata.format ?? asset.mimeType ?? "unknown",
        size: asset.size,
        hasAlpha,
        dominantColors,
      },
      semantic: {
        objects: [],
        style: inferStyle(asset.filename, metadata.format, dominantColors),
      },
      possibleUsage: inferImageUsage(metadata.width, metadata.height, hasAlpha, asset.filename),
    };

    try {
      const vision = await this.vision.analyzeImage({
        mimeType: asset.mimeType ?? "image/png",
        content,
        context: `Analyze this image asset for a generated browser game. Filename: ${asset.filename ?? asset.id}.`,
      });
      if (vision) {
        return {
          ...base,
          summary: vision.summary ?? base.summary,
          tags: unique([...(base.tags ?? []), ...(vision.tags ?? [])]),
          semantic: { ...base.semantic, ...(vision.semantic ?? {}) },
          possibleUsage: unique([...(vision.possibleUsage ?? []), ...base.possibleUsage]),
          rawOutput: vision.rawOutput,
        };
      }
    } catch (error) {
      return {
        ...base,
        rawOutput: `Vision fallback: ${error instanceof Error ? error.message : "unknown error"}`,
      };
    }

    return base;
  }
}

export async function readAssetBuffer(asset: AnalyzableAsset) {
  if (!asset.storageKey) {
    throw new Error("Asset storageKey is required for analysis.");
  }
  return storageService.getObject(asset.storageKey);
}

function inferImageUsage(width?: number, height?: number, hasAlpha?: boolean, filename?: string | null) {
  const lower = filename?.toLowerCase() ?? "";
  if (lower.includes("bg") || lower.includes("background")) {
    return ["background", "reference"];
  }
  if (lower.includes("enemy")) {
    return ["enemy_sprite", "reference"];
  }
  if (lower.includes("coin") || lower.includes("item") || lower.includes("collect")) {
    return ["collectible", "reference"];
  }
  if (hasAlpha || (width && height && Math.max(width, height) <= 512)) {
    return ["player_sprite", "enemy_sprite", "collectible", "reference"];
  }
  return ["background", "reference"];
}

function inferStyle(filename?: string | null, format?: string, colors?: string[]) {
  const lower = filename?.toLowerCase() ?? "";
  if (lower.includes("pixel")) return "pixel";
  if (lower.includes("neon")) return "neon";
  if (format === "svg") return "vector";
  return colors?.length ? "visual-reference" : "unknown";
}

function toHex(r: number, g: number, b: number) {
  return `#${[r, g, b].map((value) => Math.max(0, Math.min(255, Math.round(value))).toString(16).padStart(2, "0")).join("")}`;
}

function unique(values: string[]) {
  return Array.from(new Set(values.filter(Boolean)));
}
