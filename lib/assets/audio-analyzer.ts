import path from "node:path";
import type { AnalyzableAsset, AssetAnalysisResult, AssetAnalyzer } from "@/lib/assets/types";
import { extensionFromFilename, ffprobeJson, numberFrom, withTempFile } from "@/lib/assets/media-utils";
import { readAssetBuffer } from "@/lib/assets/image-analyzer";

export class AudioAnalyzer implements AssetAnalyzer {
  async analyze(asset: AnalyzableAsset): Promise<AssetAnalysisResult> {
    const content = await readAssetBuffer(asset);
    const extension = extensionFromFilename(asset.filename);

    return withTempFile(content, extension, async (filePath) => {
      const probed = await ffprobeJson(filePath);
      const audioStream = probed.streams?.find((stream) => stream.codec_type === "audio") ?? {};
      const duration = numberFrom(audioStream.duration) ?? numberFrom(probed.format?.duration);
      const extensionFormat = path.extname(asset.filename ?? "").replace(".", "");
      const format = String(probed.format?.format_name ?? (extensionFormat || asset.mimeType || "unknown"));
      const sampleRate = numberFrom(audioStream.sample_rate);
      const channels = numberFrom(audioStream.channels);
      const usage = duration !== null && duration <= 8 ? "sound_effect" : "background_music";

      return {
        summary: duration !== null
          ? `${Math.round(duration * 10) / 10}s audio asset suitable for ${usage}.`
          : `Audio asset suitable for ${usage}.`,
        tags: ["audio", usage, format],
        metadata: {
          duration,
          format,
          sampleRate,
          channels,
          size: asset.size,
        },
        semantic: {
          audioType: usage,
        },
        possibleUsage: [usage, "reference"],
      };
    });
  }
}
