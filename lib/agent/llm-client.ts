import type { AgentGameInput, GeneratedGameBundle, GeneratedGameFile } from "@/lib/agent/types";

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
}
