export type GameSpecV1 = {
  schemaVersion: "gameforge.gamespec.v1";
  title: string;
  description: string;
  genre: string;
  style: string;
  coreLoop: string;
  controls: string[];
  entities: Array<{
    id: string;
    type: "player" | "enemy" | "collectible" | "obstacle" | "projectile" | "background";
    behavior: string;
    assetRole?: string;
  }>;
  rules: {
    scoring: string;
    winCondition: string;
    loseCondition: string;
    difficultyCurve: string;
  };
  assetBindings: Array<{
    role: string;
    sourceAssetId?: string;
    expectedPath: string;
    usage: "sprite" | "background" | "bgm" | "sfx";
  }>;
  runtimeRequirements: {
    requiredEvents: string[];
    mustRenderWithinMs: number;
  };
};

export function validateGameSpec(value: unknown): { ok: true; value: GameSpecV1 } | { ok: false; errors: string[] } {
  const errors: string[] = [];
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return { ok: false, errors: ["GameSpec must be an object."] };
  }
  const spec = value as Partial<GameSpecV1>;
  if (spec.schemaVersion !== "gameforge.gamespec.v1") errors.push("GameSpec schemaVersion must be gameforge.gamespec.v1.");
  if (!isNonEmptyString(spec.title)) errors.push("GameSpec title is required.");
  if (!isNonEmptyString(spec.description)) errors.push("GameSpec description is required.");
  if (!isNonEmptyString(spec.genre)) errors.push("GameSpec genre is required.");
  if (!isNonEmptyString(spec.style)) errors.push("GameSpec style is required.");
  if (!isNonEmptyString(spec.coreLoop)) errors.push("GameSpec coreLoop is required.");
  if (!Array.isArray(spec.controls) || spec.controls.length === 0) errors.push("GameSpec controls are required.");
  if (!Array.isArray(spec.entities) || spec.entities.length === 0) errors.push("GameSpec entities are required.");
  if (!spec.rules || typeof spec.rules !== "object") errors.push("GameSpec rules are required.");
  if (!spec.runtimeRequirements?.requiredEvents?.includes("GAME_FIRST_RENDER")) errors.push("GameSpec runtimeRequirements must include GAME_FIRST_RENDER.");
  return errors.length ? { ok: false, errors } : { ok: true, value: spec as GameSpecV1 };
}

function isNonEmptyString(value: unknown) {
  return typeof value === "string" && value.trim().length > 0;
}
