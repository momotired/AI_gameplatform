import type { GameGenerator, GenerateGameInput, GenerateGameResult } from "@/lib/generator/types";
import type { StorageService } from "@/lib/storage";

export class TemplateGameGenerator implements GameGenerator {
  constructor(private readonly storage: StorageService) {}

  async generate(input: GenerateGameInput): Promise<GenerateGameResult> {
    const slug = this.slugify(input.title);
    const baseKey = `games/${input.creatorId}/${slug}`;
    const html = this.renderHtml(input);
    const manifest = JSON.stringify(
      {
        title: input.title,
        genre: input.genre,
        style: input.style,
        runtime: "placeholder",
      },
      null,
      2,
    );

    const bundle = await this.storage.putObject({
      key: `${baseKey}/index.html`,
      content: html,
      contentType: "text/html",
    });
    const manifestObject = await this.storage.putObject({
      key: `${baseKey}/manifest.json`,
      content: manifest,
      contentType: "application/json",
    });

    return {
      bundleUrl: bundle.url,
      bundleKey: bundle.key,
      manifestUrl: manifestObject.url,
      manifestKey: manifestObject.key,
      storageProvider: this.storage.getProvider(),
      sourceType: "generated",
      logs: ["Template generator wrote placeholder bundle and manifest."],
    };
  }

  private renderHtml(input: GenerateGameInput) {
    return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <title>${this.escapeHtml(input.title)}</title>
  </head>
  <body>
    <main>
      <h1>${this.escapeHtml(input.title)}</h1>
      <p>Game runtime will be implemented in a later milestone.</p>
    </main>
  </body>
</html>`;
  }

  private slugify(value: string) {
    return value
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 80) || "untitled-game";
  }

  private escapeHtml(value: string) {
    return value
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#039;");
  }
}
