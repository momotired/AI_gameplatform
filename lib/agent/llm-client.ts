import type { AgentGameInput, GeneratedGameBundle, GeneratedGameFile, PlannedGameSpec } from "@/lib/agent/types";
import { normalizeGeneratedArtifact } from "@/lib/agent/artifact-normalizer";
import { validateGameSpec } from "@/lib/contracts/game-spec";

type ChatMessage = {
  role: "system" | "user";
  content: string;
};

export class OpenAICompatibleClient {
  private readonly baseUrl = process.env.OPENAI_BASE_URL ?? "https://api.openai.com/v1";
  private readonly apiKey = process.env.OPENAI_API_KEY ?? "";
  private readonly model = process.env.OPENAI_MODEL ?? "gpt-4.1-mini";
  private readonly timeoutMs = Number(process.env.OPENAI_TIMEOUT_MS ?? "180000");

  isConfigured() {
    return Boolean(this.apiKey);
  }

  async planGameSpec(input: AgentGameInput): Promise<PlannedGameSpec> {
    if (!this.isConfigured()) {
      throw new Error("OPENAI_API_KEY is not configured.");
    }

    const messages: ChatMessage[] = [
      {
        role: "system",
        content: [
          "You are a game design planner for safe static browser games.",
          "Return only valid JSON.",
          "Do not generate code in this step.",
          "Design must be implementable with native HTML, CSS, JavaScript, and Canvas.",
        ].join("\n"),
      },
      {
        role: "user",
        content: JSON.stringify({
          title: input.title,
          prompt: input.prompt,
          genreHint: input.genre,
          styleHint: input.style,
          taskType: input.taskType ?? "create",
          existingManifest: input.existingFiles?.find((file) => file.path === "manifest.json")?.content,
          uploadedAssets: input.assets ?? [],
          requirements: [
            "Define a concrete playable mini-game, not a generic template.",
            "Infer concise free-text genre and style labels from the title, prompt, and uploaded assets. Do not restrict them to a preset list.",
            "Use uploaded asset analysis when useful.",
            "Include objective, core loop, controls, entities, scoring, win/lose rules, visual direction, audio direction, asset bindings, runtime events, and constraints.",
            "Runtime events must include GAME_BOOT, GAME_READY, GAME_LOOP_STARTED, GAME_FIRST_RENDER.",
          ],
          responseShape: {
            schemaVersion: "gameforge.gamespec.v1",
            title: "string",
            description: "string",
            genre: "string",
            style: "string",
            coreLoop: "string",
            controls: ["string"],
            entities: [{ id: "player", type: "player", behavior: "string", assetRole: "player_sprite" }],
            rules: {
              scoring: "string",
              winCondition: "string",
              loseCondition: "string",
              difficultyCurve: "string",
            },
            assetBindings: [{ role: "player_sprite", sourceAssetId: "string", expectedPath: "assets/player.png", usage: "sprite" }],
            runtimeRequirements: {
              requiredEvents: ["GAME_BOOT", "GAME_READY", "GAME_LOOP_STARTED", "GAME_FIRST_RENDER"],
              mustRenderWithinMs: 2000,
            },
          },
        }),
      },
    ];

    const parsed = await this.requestJson<Partial<PlannedGameSpec>>(messages);
    return normalizePlannedGameSpec(parsed, input);
  }

  async generateGame(input: AgentGameInput, feedback?: string): Promise<GeneratedGameBundle> {
    if (!this.isConfigured()) {
      throw new Error("OPENAI_API_KEY is not configured.");
    }

    const messages: ChatMessage[] = [
      {
        role: "system",
        content: [
          "You generate safe static browser games.",
          "Return only valid JSON.",
          "Allowed files: index.html, main.js, style.css, manifest.json, gameSpec.json, editSpec.json, assets/*.",
          "Use native HTML, CSS, JavaScript, and Canvas.",
          "Do not use external CDN, npm packages, React, fetch, XMLHttpRequest, WebSocket, storage, cookies, eval, Function, iframe, window.top, or parent.",
        ].join("\n"),
      },
      {
        role: "user",
        content: JSON.stringify({
          title: input.title,
          prompt: input.prompt,
          inferredGenre: input.gameSpec?.genre ?? input.genre,
          inferredStyle: input.gameSpec?.style ?? input.style,
          gameSpec: input.gameSpec,
          requirements: [
            "index.html must include ./style.css and ./main.js",
            "GameArtifact must include index.html, main.js, style.css, manifest.json, gameSpec.json, and editSpec.json",
            "main.js must pass node --check",
            "game must include keyboard controls, scoring or goal, Game Over, and Restart",
            "manifest.json must include schemaVersion gameforge.manifest.v1, title, description, entry, files, assets, controls, tags, runtimeProtocol, gameSpecPath, editSpecPath",
            "gameSpec.json must exactly serialize the provided GameSpec v1 design",
            "editSpec.json must use schemaVersion gameforge.editspec.v1 and include editable fields for playerSpeed, enemySpeed, spawnRate, targetScore, timeLimit, backgroundColor, difficulty, playerName, enemyName",
            "If using uploaded assets, reference only the provided ./assets/... relative paths in code and manifest.",
            "manifest.json asset bindings must use { role, path, sourceAssetId }.",
            "main.js must emit runtime lifecycle events using window.parent.postMessage({ type: eventName }, '*') for GAME_BOOT, GAME_READY, GAME_LOOP_STARTED, and GAME_FIRST_RENDER.",
            "GAME_FIRST_RENDER must be sent after drawing visible nonblank content to the canvas or page.",
          ],
          feedback,
          existingFiles: input.existingFiles,
          uploadedAssets: input.assets ?? [],
          assetGuidance: input.assets?.length
            ? "Use uploaded asset analysis to choose player_sprite, enemy_sprite, collectible, background, background_music, sound_effect, or reference roles. Do not fetch asset URLs from the game runtime. Only use provided bundlePath values as ./assets/... relative paths."
            : undefined,
          responseShape: {
            description: "string",
            files: [{ path: "index.html", content: "file content" }],
          },
        }),
      },
    ];

    const response = await fetch(`${this.baseUrl.replace(/\/$/, "")}/chat/completions`, {
      method: "POST",
      signal: AbortSignal.timeout(this.timeoutMs),
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${this.apiKey}`,
      },
      body: JSON.stringify({
        model: this.model,
        messages,
        temperature: 0.3,
        response_format: { type: "json_object" },
      }),
    });

    if (!response.ok) {
      throw new Error(`LLM request failed with status ${response.status}.`);
    }

    const data = (await response.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const content = data.choices?.[0]?.message?.content;

    if (!content) {
      throw new Error("LLM response did not include content.");
    }

    const parsed = JSON.parse(content) as GeneratedGameBundle;
    return normalizeGeneratedArtifact({
      description: parsed.description || `${input.title} generated from prompt.`,
      files: Array.isArray(parsed.files) ? parsed.files : [],
      logs: ["Generated files with OpenAI-compatible LLM."],
    }, input);
  }

  async fixGame(
    input: AgentGameInput,
    files: GeneratedGameFile[],
    errors: string[],
  ): Promise<GeneratedGameBundle> {
    return this.generateGame(
      {
        ...input,
        existingFiles: files,
        prompt: [
          input.prompt,
          "Fix the provided files. Return the full corrected file list only.",
          errors.join("\n"),
        ].join("\n\n"),
      },
      errors.join("\n"),
    );
  }

  private async requestJson<T>(messages: ChatMessage[]): Promise<T> {
    const response = await fetch(`${this.baseUrl.replace(/\/$/, "")}/chat/completions`, {
      method: "POST",
      signal: AbortSignal.timeout(this.timeoutMs),
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${this.apiKey}`,
      },
      body: JSON.stringify({
        model: this.model,
        messages,
        temperature: 0.25,
        response_format: { type: "json_object" },
      }),
    });

    if (!response.ok) {
      throw new Error(`LLM request failed with status ${response.status}.`);
    }

    const data = (await response.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const content = data.choices?.[0]?.message?.content;

    if (!content) {
      throw new Error("LLM response did not include content.");
    }

    return JSON.parse(content) as T;
  }
}

function normalizePlannedGameSpec(spec: Partial<PlannedGameSpec>, input: AgentGameInput): PlannedGameSpec {
  const normalized: PlannedGameSpec = {
    schemaVersion: "gameforge.gamespec.v1",
    title: stringOr(spec.title, input.title),
    description: stringOr(spec.description, `${input.title} generated from prompt.`),
    genre: stringOr(spec.genre, input.genre ?? inferGenreLabel(input.prompt)),
    style: stringOr(spec.style, input.style ?? inferStyleLabel(input.prompt)),
    coreLoop: typeof spec.coreLoop === "string" ? spec.coreLoop : stringArray(spec.coreLoop, ["Move", "Avoid hazards", "Collect points", "Restart after game over"]).join(" -> "),
    controls: stringArray(spec.controls, ["Arrow keys to move", "Restart button"]),
    entities: Array.isArray(spec.entities) && spec.entities.length > 0
      ? spec.entities.map((entity) => ({
          id: stringOr(entity.id, "entity"),
          type: normalizeEntityType(entity.type),
          behavior: stringOr(entity.behavior, "Moves or interacts in the game loop."),
          assetRole: typeof entity.assetRole === "string" ? entity.assetRole : undefined,
        }))
      : [
          { id: "player", type: "player", behavior: "Controlled by arrow keys." },
          { id: "hazard", type: "enemy", behavior: "Moves toward the player or across the stage." },
        ],
    rules: {
      scoring: stringOr(spec.rules?.scoring, "Increase score through survival time or collectibles."),
      winCondition: stringOr(spec.rules?.winCondition, "Reach the target score or survive the timer."),
      loseCondition: stringOr(spec.rules?.loseCondition, "Game over when the player collides with a hazard."),
      difficultyCurve: stringOr(spec.rules?.difficultyCurve, "Increase hazard speed and spawn rate over time."),
    },
    assetBindings: Array.isArray(spec.assetBindings)
      ? spec.assetBindings.map((binding) => ({
          role: stringOr(binding.role, "reference"),
          sourceAssetId: typeof binding.sourceAssetId === "string" ? binding.sourceAssetId : undefined,
          expectedPath: stringOr(binding.expectedPath, "assets/asset.png"),
          usage: normalizeAssetUsage(binding.usage),
        }))
      : [],
    runtimeRequirements: {
      requiredEvents: stringArray(spec.runtimeRequirements?.requiredEvents, ["GAME_BOOT", "GAME_READY", "GAME_LOOP_STARTED", "GAME_FIRST_RENDER"]),
      mustRenderWithinMs: typeof spec.runtimeRequirements?.mustRenderWithinMs === "number" ? spec.runtimeRequirements.mustRenderWithinMs : 2000,
    },
  };
  const validation = validateGameSpec(normalized);
  if (!validation.ok) {
    throw new Error(`LLM GameSpec failed validation: ${validation.errors.join("; ")}`);
  }
  return normalized;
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

function stringArray(value: unknown, fallback: string[]) {
  return Array.isArray(value) && value.length > 0 ? value.map(String).filter(Boolean) : fallback;
}

function normalizeEntityType(value: unknown): PlannedGameSpec["entities"][number]["type"] {
  return value === "enemy" || value === "collectible" || value === "obstacle" || value === "projectile" || value === "background" ? value : "player";
}

function normalizeAssetUsage(value: unknown): PlannedGameSpec["assetBindings"][number]["usage"] {
  return value === "background" || value === "bgm" || value === "sfx" ? value : "sprite";
}
