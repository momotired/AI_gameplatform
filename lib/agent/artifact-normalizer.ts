import { normalizeGeneratedPath } from "@/lib/agent/checker";
import type { AgentGameInput, GeneratedGameBundle, GeneratedGameFile } from "@/lib/agent/types";
import type { EditSpecV1 } from "@/lib/contracts/edit-spec";
import type { GameManifestV1 } from "@/lib/contracts/game-artifact";
import type { GameSpecV1 } from "@/lib/contracts/game-spec";

const requiredEvents = ["GAME_BOOT", "GAME_READY", "GAME_LOOP_STARTED", "GAME_FIRST_RENDER"];

export function normalizeGeneratedArtifact(bundle: GeneratedGameBundle, input: AgentGameInput): GeneratedGameBundle {
  const files = new Map(bundle.files.map((file) => [normalizeGeneratedPath(file.path), file.content]));
  const gameSpec = readJson<GameSpecV1>(files.get("gameSpec.json")) ?? input.gameSpec ?? fallbackGameSpec(input, bundle.description);
  const editSpec = normalizeEditSpec(readJson<Partial<EditSpecV1>>(files.get("editSpec.json")));
  const manifest = normalizeManifest(readJson<Partial<GameManifestV1>>(files.get("manifest.json")), input, bundle.description, gameSpec);

  const normalizedFiles: GeneratedGameFile[] = [];
  for (const file of bundle.files) {
    const normalizedPath = normalizeGeneratedPath(file.path);
    if (normalizedPath === "manifest.json" || normalizedPath === "gameSpec.json" || normalizedPath === "editSpec.json") {
      continue;
    }
    normalizedFiles.push({ path: normalizedPath, content: file.content });
  }

  return {
    ...bundle,
    files: [
      ...normalizedFiles,
      { path: "manifest.json", content: JSON.stringify(manifest, null, 2) },
      { path: "gameSpec.json", content: JSON.stringify(gameSpec, null, 2) },
      { path: "editSpec.json", content: JSON.stringify(editSpec, null, 2) },
    ],
    logs: [...bundle.logs, "Normalized GameArtifact protocol files."],
  };
}

function normalizeManifest(
  manifest: Partial<GameManifestV1> | null,
  input: AgentGameInput,
  description: string,
  gameSpec: GameSpecV1,
): GameManifestV1 {
  return {
    schemaVersion: "gameforge.manifest.v1",
    title: stringOr(manifest?.title, gameSpec.title || input.title),
    description: stringOr(manifest?.description, description || gameSpec.description),
    entry: "index.html",
    files: {
      html: "index.html",
      script: "main.js",
      style: "style.css",
    },
    assets: normalizeAssets(manifest?.assets, input),
    controls: Array.isArray(manifest?.controls) && manifest.controls.length ? manifest.controls.map(String) : gameSpec.controls,
    tags: Array.isArray(manifest?.tags) && manifest.tags.length ? manifest.tags.map(String) : ["generated", gameSpec.genre, gameSpec.style],
    runtimeProtocol: {
      requiredEvents: uniqueStrings([...(manifest?.runtimeProtocol?.requiredEvents ?? []), ...requiredEvents]),
    },
    gameSpecPath: "gameSpec.json",
    editSpecPath: "editSpec.json",
  };
}

function normalizeEditSpec(value: Partial<EditSpecV1> | null): EditSpecV1 {
  return {
    schemaVersion: "gameforge.editspec.v1",
    editableFields: defaultEditFields().map((fallback) => {
      const existing = value?.editableFields?.find((field) => field.key === fallback.key);
      return {
        ...fallback,
        ...existing,
        key: fallback.key,
        label: stringOr(existing?.label, fallback.label),
        type: fallback.type,
        description: stringOr(existing?.description, fallback.description),
        affects: existing?.affects ?? fallback.affects,
      };
    }),
    safeEditRules: {
      regenerateRequired: typeof value?.safeEditRules?.regenerateRequired === "boolean" ? value.safeEditRules.regenerateRequired : true,
      affectedFiles: Array.isArray(value?.safeEditRules?.affectedFiles) && value.safeEditRules.affectedFiles.length
        ? value.safeEditRules.affectedFiles.map(String)
        : ["main.js", "style.css", "manifest.json", "gameSpec.json", "editSpec.json"],
    },
  };
}

function fallbackGameSpec(input: AgentGameInput, description: string): GameSpecV1 {
  return {
    schemaVersion: "gameforge.gamespec.v1",
    title: input.title,
    description: description || `${input.title} generated from prompt.`,
    genre: input.genre ?? inferGenreLabel(input.prompt),
    style: input.style ?? inferStyleLabel(input.prompt),
    coreLoop: "Move the player, collect score, avoid hazards, and restart after game over.",
    controls: ["Arrow keys to move", "Restart button"],
    entities: [
      { id: "player", type: "player", behavior: "Controlled by arrow keys." },
      { id: "hazard", type: "enemy", behavior: "Moves through the arena and causes game over on collision." },
      { id: "collectible", type: "collectible", behavior: "Awards score when collected." },
    ],
    rules: {
      scoring: "Gain score by collecting items or surviving.",
      winCondition: "Reach the target score or survive the timer.",
      loseCondition: "Colliding with a hazard ends the run.",
      difficultyCurve: "Hazards become faster or more frequent over time.",
    },
    assetBindings: [],
    runtimeRequirements: {
      requiredEvents,
      mustRenderWithinMs: 2000,
    },
  };
}

function defaultEditFields(): EditSpecV1["editableFields"] {
  return [
    { key: "playerSpeed", label: "Player speed", type: "number", defaultValue: 260, min: 80, max: 520, description: "Controls how fast the player moves.", affects: "mechanic" },
    { key: "enemySpeed", label: "Enemy speed", type: "number", defaultValue: 150, min: 60, max: 420, description: "Controls hazard movement speed.", affects: "difficulty" },
    { key: "spawnRate", label: "Spawn rate", type: "number", defaultValue: 0.55, min: 0.2, max: 2, description: "Seconds between hazard spawns.", affects: "difficulty" },
    { key: "targetScore", label: "Target score", type: "number", defaultValue: 100, min: 10, max: 1000, description: "Score goal for the run.", affects: "mechanic" },
    { key: "timeLimit", label: "Time limit", type: "number", defaultValue: 60, min: 15, max: 300, description: "Optional run duration in seconds.", affects: "difficulty" },
    { key: "backgroundColor", label: "Background color", type: "color", defaultValue: "#020617", description: "Main canvas background color.", affects: "visual" },
    { key: "difficulty", label: "Difficulty", type: "select", defaultValue: "normal", options: ["easy", "normal", "hard"], description: "Overall difficulty preset.", affects: "difficulty" },
    { key: "playerName", label: "Player name", type: "text", defaultValue: "Player", description: "Player display name.", affects: "metadata" },
    { key: "enemyName", label: "Enemy name", type: "text", defaultValue: "Hazard", description: "Enemy display name.", affects: "metadata" },
  ];
}

function normalizeAssets(value: unknown, input: AgentGameInput): GameManifestV1["assets"] {
  if (!Array.isArray(value)) {
    return [];
  }
  const knownAssetIds = new Set((input.assets ?? []).map((asset) => asset.id));
  return value.flatMap((asset) => {
    if (!asset || typeof asset !== "object" || Array.isArray(asset)) {
      return [];
    }
    const item = asset as { role?: unknown; path?: unknown; sourceAssetId?: unknown; mimeType?: unknown };
    const path = typeof item.path === "string" ? normalizeGeneratedPath(item.path) : "";
    const sourceAssetId = typeof item.sourceAssetId === "string" ? item.sourceAssetId : "";
    if (!path.startsWith("assets/") || !sourceAssetId || !knownAssetIds.has(sourceAssetId)) {
      return [];
    }
    return [{
      role: stringOr(item.role, "asset"),
      path,
      sourceAssetId,
      mimeType: typeof item.mimeType === "string" ? item.mimeType : undefined,
    }];
  });
}

function readJson<T>(content?: string) {
  if (!content) {
    return null;
  }
  try {
    return JSON.parse(content) as T;
  } catch {
    return null;
  }
}

function stringOr(value: unknown, fallback: string) {
  return typeof value === "string" && value.trim() ? value : fallback;
}

function inferGenreLabel(prompt: string) {
  const value = prompt.toLowerCase();
  if (value.includes("platform") || value.includes("mario") || value.includes("跳跃") || value.includes("闯关")) return "platformer";
  if (value.includes("shoot") || value.includes("射击")) return "shooter";
  if (value.includes("collect") || value.includes("收集")) return "collector";
  if (value.includes("puzzle") || value.includes("解谜")) return "puzzle";
  return "custom";
}

function inferStyleLabel(prompt: string) {
  const value = prompt.toLowerCase();
  if (value.includes("pixel") || value.includes("像素")) return "pixel";
  if (value.includes("neon") || value.includes("霓虹")) return "neon";
  if (value.includes("cartoon") || value.includes("卡通")) return "cartoon";
  if (value.includes("fantasy") || value.includes("奇幻")) return "fantasy";
  return "auto";
}

function uniqueStrings(values: unknown[]) {
  return Array.from(new Set(values.map(String).filter(Boolean)));
}
