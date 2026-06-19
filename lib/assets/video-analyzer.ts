import { readFile } from "node:fs/promises";
import path from "node:path";
import type { AnalyzableAsset, AssetAnalysisResult, AssetAnalyzer } from "@/lib/assets/types";
import { ImageAnalyzer } from "@/lib/assets/image-analyzer";
import { extensionFromFilename, extractVideoFrame, ffprobeJson, numberFrom, withTempFile } from "@/lib/assets/media-utils";
import { readAssetBuffer } from "@/lib/assets/image-analyzer";
import { storageService } from "@/lib/storage";
import { safeStorageName } from "@/lib/utils";

export class VideoAnalyzer implements AssetAnalyzer {
  private readonly imageAnalyzer = new ImageAnalyzer();

  async analyze(asset: AnalyzableAsset): Promise<AssetAnalysisResult> {
    const content = await readAssetBuffer(asset);
    const extension = extensionFromFilename(asset.filename);

    return withTempFile(content, extension, async (filePath, tempDir) => {
      const probed = await ffprobeJson(filePath);
      const videoStream = probed.streams?.find((stream) => stream.codec_type === "video") ?? {};
      const duration = numberFrom(videoStream.duration) ?? numberFrom(probed.format?.duration) ?? 0;
      const width = numberFrom(videoStream.width);
      const height = numberFrom(videoStream.height);
      const fps = fpsFromRate(String(videoStream.avg_frame_rate ?? videoStream.r_frame_rate ?? ""));
      const frameCount = Math.max(1, Math.min(5, Math.floor(duration) > 0 ? 3 : 1));
      const keyframes = [];
      const frameAnalyses = [];

      for (let index = 0; index < frameCount; index += 1) {
        const timestamp = duration > 1 ? (duration * (index + 1)) / (frameCount + 1) : 0;
        const framePath = path.join(tempDir, `frame-${index + 1}.jpg`);
        try {
          await extractVideoFrame(filePath, framePath, timestamp);
          const frameContent = await readFile(framePath);
          const stored = await storageService.putObject({
            key: `assets/analysis/${asset.id}/keyframes/frame-${index + 1}.jpg`,
            content: frameContent,
            contentType: "image/jpeg",
          });
          keyframes.push({
            url: stored.url,
            storageKey: stored.key,
            timestamp,
          });
          frameAnalyses.push(await this.imageAnalyzer.analyze({
            ...asset,
            id: `${asset.id}-frame-${index + 1}`,
            type: "image",
            filename: `frame-${index + 1}.jpg`,
            mimeType: "image/jpeg",
            size: frameContent.length,
            url: stored.url,
            storageKey: stored.key,
            storageProvider: stored.provider,
          }));
        } catch {
          // A single frame extraction failure should not fail the whole video fallback.
        }
      }

      const tags = unique(["video", ...frameAnalyses.flatMap((analysis) => analysis.tags).slice(0, 12)]);
      const possibleGameIdeas = inferVideoIdeas(frameAnalyses.map((analysis) => analysis.summary));

      return {
        summary: [
          `${Math.round(duration * 10) / 10}s video asset.`,
          frameAnalyses.length > 0 ? `Keyframe summary: ${frameAnalyses.map((analysis) => analysis.summary).join(" ")}` : "No keyframes could be analyzed.",
        ].join(" "),
        tags,
        metadata: {
          duration,
          width,
          height,
          fps,
          format: probed.format?.format_name ?? asset.mimeType ?? "unknown",
          thumbnail: keyframes[0]?.url ?? null,
          keyframes,
          size: asset.size,
        },
        semantic: {
          possibleGameIdeas,
          keyframeAnalyses: frameAnalyses.map((analysis) => ({
            summary: analysis.summary,
            tags: analysis.tags,
            semantic: analysis.semantic,
          })),
        },
        possibleUsage: ["background", "reference"],
      };
    });
  }
}

function fpsFromRate(value: string) {
  if (!value || value === "0/0") return null;
  const [left, right] = value.split("/").map(Number);
  if (!Number.isFinite(left)) return null;
  if (!right) return left;
  return Math.round((left / right) * 100) / 100;
}

function inferVideoIdeas(summaries: string[]) {
  const text = summaries.join(" ").toLowerCase();
  if (text.includes("space") || text.includes("neon")) return ["neon dodging game", "space shooter"];
  if (text.includes("cat") || text.includes("animal")) return ["pet collector", "animal runner"];
  return ["movement-inspired arcade game", "background reference for scene style"];
}

function unique(values: string[]) {
  return Array.from(new Set(values.filter(Boolean).map((value) => safeStorageName(value).replace(/-/g, "_"))));
}
