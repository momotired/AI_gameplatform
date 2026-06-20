import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import type { CheckResult, GeneratedGameFile } from "@/lib/agent/types";
import { validateEditSpec } from "@/lib/contracts/edit-spec";
import { validateGameManifest, validateGameArtifactParts } from "@/lib/contracts/game-artifact";
import { validateGameSpec } from "@/lib/contracts/game-spec";

const execFileAsync = promisify(execFile);

const requiredFiles = ["index.html", "main.js", "style.css", "manifest.json", "gameSpec.json", "editSpec.json"];
const forbiddenPatterns = [
  /\bfetch\s*\(/,
  /\bXMLHttpRequest\b/,
  /\bWebSocket\b/,
  /\blocalStorage\b/,
  /\bsessionStorage\b/,
  /\bdocument\s*\.\s*cookie\b/,
  /\beval\s*\(/,
  /\bnew\s+Function\b/,
  /<script[^>]+src=["']https?:\/\//i,
  /<iframe\b/i,
  /\bwindow\s*\.\s*top\b/,
];

export async function checkGeneratedFiles(files: GeneratedGameFile[]): Promise<CheckResult> {
  const errors: string[] = [];
  const fileMap = new Map(files.map((file) => [normalizeGeneratedPath(file.path), file.content]));

  for (const file of files) {
    const normalizedPath = normalizeGeneratedPath(file.path);
    if (!normalizedPath || normalizedPath.startsWith("../") || path.isAbsolute(file.path)) {
      errors.push(`Invalid file path: ${file.path}`);
    }
    if (!isAllowedPath(normalizedPath)) {
      errors.push(`File path is not allowed: ${file.path}`);
    }
  }

  for (const requiredFile of requiredFiles) {
    if (!fileMap.has(requiredFile)) {
      errors.push(`${requiredFile} is required.`);
    }
  }

  const html = fileMap.get("index.html") ?? "";
  if (!html.includes('href="./style.css"') && !html.includes("href='./style.css'")) {
    errors.push("index.html must reference ./style.css.");
  }
  if (!html.includes('src="./main.js"') && !html.includes("src='./main.js'")) {
    errors.push("index.html must reference ./main.js.");
  }

  const manifestContent = fileMap.get("manifest.json");
  if (manifestContent) {
    try {
      const manifest = JSON.parse(manifestContent) as { entry?: string; assets?: unknown };
      if (manifest.entry !== "index.html") {
        errors.push('manifest.json entry must be "index.html".');
      }
      const manifestValidation = validateGameManifest(manifest);
      if (!manifestValidation.ok) {
        errors.push(...manifestValidation.errors);
      }
      if (Array.isArray(manifest.assets)) {
        for (const asset of manifest.assets) {
          if (!asset || typeof asset !== "object" || Array.isArray(asset)) {
            errors.push("manifest.json assets must contain objects.");
            continue;
          }
          const binding = asset as { path?: unknown; sourceAssetId?: unknown; role?: unknown };
          if (
            typeof binding.path !== "string" ||
            binding.path.includes("..") ||
            path.isAbsolute(binding.path) ||
            !normalizeGeneratedPath(binding.path).startsWith("assets/")
          ) {
            errors.push("manifest.json asset path must be inside assets/.");
          }
          if (typeof binding.sourceAssetId !== "string" || !binding.sourceAssetId) {
            errors.push("manifest.json asset binding requires sourceAssetId.");
          }
          if (typeof binding.role !== "string" || !binding.role) {
            errors.push("manifest.json asset binding requires role.");
          }
        }
      }
    } catch {
      errors.push("manifest.json must be valid JSON.");
    }
  }

  const gameSpecContent = fileMap.get("gameSpec.json");
  const editSpecContent = fileMap.get("editSpec.json");
  if (gameSpecContent) {
    try {
      const validation = validateGameSpec(JSON.parse(gameSpecContent) as unknown);
      if (!validation.ok) errors.push(...validation.errors);
    } catch {
      errors.push("gameSpec.json must be valid JSON.");
    }
  }
  if (editSpecContent) {
    try {
      const validation = validateEditSpec(JSON.parse(editSpecContent) as unknown);
      if (!validation.ok) errors.push(...validation.errors);
    } catch {
      errors.push("editSpec.json must be valid JSON.");
    }
  }
  if (manifestContent && gameSpecContent && editSpecContent) {
    try {
      const validation = validateGameArtifactParts({
        manifest: JSON.parse(manifestContent) as unknown,
        gameSpec: JSON.parse(gameSpecContent) as unknown,
        editSpec: JSON.parse(editSpecContent) as unknown,
      });
      if (!validation.ok) errors.push(...validation.errors);
    } catch {
      errors.push("GameArtifact protocol files must be valid JSON.");
    }
  }

  for (const file of files) {
    for (const pattern of forbiddenPatterns) {
      if (pattern.test(file.content)) {
        errors.push(`Forbidden pattern ${pattern} found in ${file.path}.`);
      }
    }
  }

  const mainJs = fileMap.get("main.js");
  if (mainJs) {
    const tempDir = await mkdtemp(path.join(tmpdir(), "gameforge-check-"));
    const tempFile = path.join(tempDir, "main.js");
    try {
      await writeFile(tempFile, mainJs);
      await execFileAsync("node", ["--check", tempFile]);
    } catch (error) {
      errors.push(`main.js failed node --check: ${error instanceof Error ? error.message : "unknown error"}`);
    } finally {
      await rm(tempDir, { recursive: true, force: true });
    }
  }

  return {
    ok: errors.length === 0,
    errors,
  };
}

export function normalizeGeneratedPath(filePath: string) {
  return filePath
    .replace(/\\/g, "/")
    .split("/")
    .filter((part) => part && part !== "." && part !== "..")
    .join("/");
}

function isAllowedPath(filePath: string) {
  return requiredFiles.includes(filePath) || filePath.startsWith("assets/");
}
