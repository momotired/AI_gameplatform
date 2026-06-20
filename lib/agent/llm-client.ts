import type { AgentGameInput, GeneratedGameBundle, GeneratedGameFile, PlannedGameSpec } from "@/lib/agent/types";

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
          genre: input.genre,
          style: input.style,
          taskType: input.taskType ?? "create",
          existingManifest: input.existingFiles?.find((file) => file.path === "manifest.json")?.content,
          uploadedAssets: input.assets ?? [],
          requirements: [
            "Define a concrete playable mini-game, not a generic template.",
            "Use uploaded asset analysis when useful.",
            "Include objective, core loop, controls, entities, scoring, win/lose rules, visual direction, audio direction, asset bindings, runtime events, and constraints.",
            "Runtime events must include GAME_BOOT, GAME_READY, GAME_LOOP_STARTED, GAME_FIRST_RENDER.",
          ],
          responseShape: {
            title: "string",
            summary: "string",
            genre: "string",
            style: "string",
            objective: "string",
            coreLoop: ["string"],
            controls: ["string"],
            entities: [{ name: "string", role: "string", behavior: "string" }],
            scoring: "string",
            winLoseRules: ["string"],
            visualDirection: "string",
            audioDirection: "string",
            assetBindings: [{ role: "string", sourceAssetId: "string", bundlePath: "string", reason: "string" }],
            runtimeEvents: ["GAME_BOOT", "GAME_READY", "GAME_LOOP_STARTED", "GAME_FIRST_RENDER"],
            constraints: ["string"],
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
          "Allowed files: index.html, main.js, style.css, manifest.json, assets/*.",
          "Use native HTML, CSS, JavaScript, and Canvas.",
          "Do not use external CDN, npm packages, React, fetch, XMLHttpRequest, WebSocket, storage, cookies, eval, Function, iframe, window.top, or parent.",
        ].join("\n"),
      },
      {
        role: "user",
        content: JSON.stringify({
          title: input.title,
          prompt: input.prompt,
          genre: input.genre,
          style: input.style,
          gameSpec: input.gameSpec,
          requirements: [
            "index.html must include ./style.css and ./main.js",
            "main.js must pass node --check",
            "game must include keyboard controls, scoring or goal, Game Over, and Restart",
            "manifest.json must include title, genre, style, entry, description",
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
    return {
      description: parsed.description || `${input.title} generated from prompt.`,
      files: Array.isArray(parsed.files) ? parsed.files : [],
      logs: ["Generated files with OpenAI-compatible LLM."],
    };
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
  return {
    title: stringOr(spec.title, input.title),
    summary: stringOr(spec.summary, `${input.title} generated from prompt.`),
    genre: stringOr(spec.genre, input.genre),
    style: stringOr(spec.style, input.style),
    objective: stringOr(spec.objective, "Survive, score points, and restart after game over."),
    coreLoop: stringArray(spec.coreLoop, ["Move", "Avoid hazards", "Collect points", "Restart after game over"]),
    controls: stringArray(spec.controls, ["Arrow keys to move", "Restart button"]),
    entities: Array.isArray(spec.entities) && spec.entities.length > 0
      ? spec.entities.map((entity) => ({
          name: stringOr(entity.name, "Entity"),
          role: stringOr(entity.role, "gameplay"),
          behavior: stringOr(entity.behavior, "Moves or interacts in the game loop."),
        }))
      : [
          { name: "Player", role: "player", behavior: "Controlled by arrow keys." },
          { name: "Hazard", role: "enemy", behavior: "Moves toward the player or across the stage." },
        ],
    scoring: stringOr(spec.scoring, "Increase score through survival time or collectibles."),
    winLoseRules: stringArray(spec.winLoseRules, ["Game over when the player collides with a hazard."]),
    visualDirection: stringOr(spec.visualDirection, `${input.style} visual style.`),
    audioDirection: typeof spec.audioDirection === "string" ? spec.audioDirection : undefined,
    assetBindings: Array.isArray(spec.assetBindings)
      ? spec.assetBindings.map((binding) => ({
          role: stringOr(binding.role, "reference"),
          sourceAssetId: typeof binding.sourceAssetId === "string" ? binding.sourceAssetId : undefined,
          bundlePath: typeof binding.bundlePath === "string" ? binding.bundlePath : undefined,
          reason: stringOr(binding.reason, "Suggested by asset analysis."),
        }))
      : [],
    runtimeEvents: stringArray(spec.runtimeEvents, ["GAME_BOOT", "GAME_READY", "GAME_LOOP_STARTED", "GAME_FIRST_RENDER"]),
    constraints: stringArray(spec.constraints, [
      "Use only index.html, main.js, style.css, manifest.json, and assets/*.",
      "Do not use network, storage APIs, cookies, eval, external scripts, or iframes.",
    ]),
  };
}

function stringOr(value: unknown, fallback: string) {
  return typeof value === "string" && value.trim() ? value : fallback;
}

function stringArray(value: unknown, fallback: string[]) {
  return Array.isArray(value) && value.length > 0 ? value.map(String).filter(Boolean) : fallback;
}
