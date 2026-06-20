import type { EditSpecV1 } from "@/lib/contracts/edit-spec";
import { validateEditSpec } from "@/lib/contracts/edit-spec";
import type { GameSpecV1 } from "@/lib/contracts/game-spec";
import { validateGameSpec } from "@/lib/contracts/game-spec";

export type GameManifestV1 = {
  schemaVersion: "gameforge.manifest.v1";
  title: string;
  description: string;
  entry: "index.html";
  files: {
    html: "index.html";
    script: "main.js";
    style: "style.css";
  };
  assets: Array<{
    role: string;
    path: string;
    sourceAssetId?: string;
    mimeType?: string;
  }>;
  controls: string[];
  tags: string[];
  runtimeProtocol: {
    requiredEvents: string[];
  };
  gameSpecPath?: "gameSpec.json";
  editSpecPath?: "editSpec.json";
};

export type GameArtifactV1 = {
  manifest: GameManifestV1;
  gameSpec: GameSpecV1;
  editSpec: EditSpecV1;
};

export function validateGameManifest(value: unknown): { ok: true; value: GameManifestV1 } | { ok: false; errors: string[] } {
  const errors: string[] = [];
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return { ok: false, errors: ["Manifest must be an object."] };
  }
  const manifest = value as Partial<GameManifestV1>;
  if (manifest.schemaVersion !== "gameforge.manifest.v1") errors.push("Manifest schemaVersion must be gameforge.manifest.v1.");
  if (manifest.entry !== "index.html") errors.push("Manifest entry must be index.html.");
  if (manifest.files?.html !== "index.html" || manifest.files?.script !== "main.js" || manifest.files?.style !== "style.css") {
    errors.push("Manifest files must point to index.html, main.js, and style.css.");
  }
  if (!manifest.runtimeProtocol?.requiredEvents?.includes("GAME_FIRST_RENDER")) {
    errors.push("Manifest runtimeProtocol must include GAME_FIRST_RENDER.");
  }
  return errors.length ? { ok: false, errors } : { ok: true, value: manifest as GameManifestV1 };
}

export function validateGameArtifactParts(parts: { manifest: unknown; gameSpec: unknown; editSpec: unknown }) {
  const manifest = validateGameManifest(parts.manifest);
  const gameSpec = validateGameSpec(parts.gameSpec);
  const editSpec = validateEditSpec(parts.editSpec);
  const errors = [
    ...(manifest.ok ? [] : manifest.errors),
    ...(gameSpec.ok ? [] : gameSpec.errors),
    ...(editSpec.ok ? [] : editSpec.errors),
  ];
  if (errors.length || !manifest.ok || !gameSpec.ok || !editSpec.ok) {
    return { ok: false as const, errors };
  }
  return { ok: true as const, value: { manifest: manifest.value, gameSpec: gameSpec.value, editSpec: editSpec.value } };
}
