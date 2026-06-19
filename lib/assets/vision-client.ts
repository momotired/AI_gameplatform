import type { AssetAnalysisResult, VisionAnalysisInput } from "@/lib/assets/types";

type ChatMessage = {
  role: "system" | "user";
  content: Array<
    | { type: "text"; text: string }
    | { type: "image_url"; image_url: { url: string } }
  >;
};

export class VisionAnalysisClient {
  private readonly baseUrl = process.env.OPENAI_BASE_URL ?? "https://api.openai.com/v1";
  private readonly apiKey = process.env.OPENAI_API_KEY ?? "";
  private readonly model = process.env.OPENAI_VISION_MODEL ?? "";
  private readonly timeoutMs = Number(process.env.OPENAI_TIMEOUT_MS ?? "180000");

  isConfigured() {
    return Boolean(this.apiKey && this.model);
  }

  async analyzeImage(input: VisionAnalysisInput): Promise<Partial<AssetAnalysisResult> | null> {
    if (!this.isConfigured()) {
      return null;
    }

    const dataUrl = `data:${input.mimeType};base64,${input.content.toString("base64")}`;
    const messages: ChatMessage[] = [
      {
        role: "system",
        content: [
          {
            type: "text",
            text: [
              "Analyze an uploaded game creation asset.",
              "Return only valid JSON with summary, tags, semantic, and possibleUsage.",
              "possibleUsage should use roles like player_sprite, enemy_sprite, collectible, background, reference.",
            ].join("\n"),
          },
        ],
      },
      {
        role: "user",
        content: [
          { type: "text", text: input.context },
          { type: "image_url", image_url: { url: dataUrl } },
        ],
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
        temperature: 0.1,
        response_format: { type: "json_object" },
      }),
    });

    if (!response.ok) {
      throw new Error(`Vision request failed with status ${response.status}.`);
    }

    const data = (await response.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const content = data.choices?.[0]?.message?.content;
    if (!content) {
      return null;
    }

    const parsed = JSON.parse(content) as Partial<AssetAnalysisResult>;
    return {
      summary: typeof parsed.summary === "string" ? parsed.summary : undefined,
      tags: Array.isArray(parsed.tags) ? parsed.tags.map(String) : undefined,
      semantic: isRecord(parsed.semantic) ? parsed.semantic : undefined,
      possibleUsage: Array.isArray(parsed.possibleUsage) ? parsed.possibleUsage.map(String) : undefined,
      rawOutput: content,
    };
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === "object" && !Array.isArray(value));
}
