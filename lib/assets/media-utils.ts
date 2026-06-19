import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { execFile } from "node:child_process";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

export async function withTempFile<T>(buffer: Buffer, extension: string, callback: (filePath: string, tempDir: string) => Promise<T>) {
  const tempDir = await mkdtemp(path.join(tmpdir(), "gameforge-asset-"));
  const filePath = path.join(tempDir, `input${extension || ".bin"}`);
  try {
    await writeFile(filePath, buffer);
    return await callback(filePath, tempDir);
  } finally {
    await rm(tempDir, { recursive: true, force: true });
  }
}

export async function ffprobeJson(filePath: string) {
  const { stdout } = await execFileAsync("ffprobe", [
    "-v",
    "error",
    "-print_format",
    "json",
    "-show_format",
    "-show_streams",
    filePath,
  ]);
  return JSON.parse(stdout) as {
    streams?: Array<Record<string, unknown>>;
    format?: Record<string, unknown>;
  };
}

export async function extractVideoFrame(inputPath: string, outputPath: string, timestamp: number) {
  await execFileAsync("ffmpeg", [
    "-y",
    "-ss",
    String(Math.max(0, timestamp)),
    "-i",
    inputPath,
    "-frames:v",
    "1",
    "-vf",
    "scale='min(640,iw)':-1",
    outputPath,
  ]);
}

export function extensionFromFilename(filename?: string | null) {
  const ext = filename ? path.extname(filename) : "";
  return ext && ext.length <= 12 ? ext : ".bin";
}

export function numberFrom(value: unknown) {
  const parsed = typeof value === "number" ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}
