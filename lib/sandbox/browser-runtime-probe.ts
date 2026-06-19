import { mkdir } from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { chromium } from "playwright";
import type { RuntimeLogEntry, RuntimeReport } from "@/lib/agent/types";

const requiredEvents = ["GAME_BOOT", "GAME_READY", "GAME_LOOP_STARTED", "GAME_FIRST_RENDER"];

export async function runBrowserRuntimeProbe(tempDir: string): Promise<RuntimeReport> {
  const events: string[] = [];
  const consoleEntries: RuntimeLogEntry[] = [];
  const pageErrors: string[] = [];
  const failedRequests: Array<{ url: string; failure: string }> = [];
  const screenshotPath = path.join(tempDir, "runtime-report", "screenshot.png");
  await mkdir(path.dirname(screenshotPath), { recursive: true });

  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 900, height: 560 }, deviceScaleFactor: 1 });

  try {
    await page.exposeFunction("__gameforgeRuntimeEvent", (eventName: string, data?: unknown) => {
      const normalized = String(eventName);
      events.push(normalized);
      consoleEntries.push({
        type: "event",
        message: normalized,
        url: typeof data === "undefined" ? undefined : JSON.stringify(data).slice(0, 300),
      });
    });

    await page.addInitScript({
      content: `
        (() => {
          const post = (name, data) => {
            if (window.__gameforgeRuntimeEvent) {
              window.__gameforgeRuntimeEvent(name, data);
            }
          };
          window.addEventListener("message", (event) => {
            const data = event.data || {};
            const eventName = data.event || data.name || data.type;
            if (typeof eventName === "string" && eventName.startsWith("GAME_")) {
              post(eventName, data.data);
            }
          });
          window.addEventListener("gameforge:runtime", (event) => {
            const detail = event.detail || {};
            const eventName = detail.event || detail.name;
            if (eventName) {
              post(eventName, detail.data);
            }
          });
          document.addEventListener("DOMContentLoaded", () => post("GAME_BOOT"));
        })();
      `,
    });

    page.on("console", (message) => {
      const type = message.type();
      consoleEntries.push({
        type: type === "warning" ? "warning" : type === "error" ? "error" : "log",
        message: message.text(),
      });
      const text = message.text();
      if (text.startsWith("GAME_")) {
        events.push(text.split(/\s+/)[0]);
      }
    });
    page.on("pageerror", (error) => {
      pageErrors.push(error.message);
      consoleEntries.push({ type: "pageerror", message: error.message });
    });
    page.on("requestfailed", (request) => {
      failedRequests.push({
        url: request.url(),
        failure: request.failure()?.errorText ?? "unknown",
      });
    });

    await page.goto(pathToFileURL(path.join(tempDir, "index.html")).toString(), {
      waitUntil: "load",
      timeout: 6000,
    });
    await page.waitForTimeout(1800);
    await page.screenshot({ path: screenshotPath, fullPage: false });

    const pixelSample = await page.evaluate(() => {
      const canvas = document.querySelector("canvas");
      const target = canvas ?? document.body;
      const rect = target.getBoundingClientRect();
      const width = Math.max(1, Math.min(160, Math.floor(rect.width || window.innerWidth)));
      const height = Math.max(1, Math.min(100, Math.floor(rect.height || window.innerHeight)));
      const sample = document.createElement("canvas");
      sample.width = width;
      sample.height = height;
      const ctx = sample.getContext("2d");
      if (!ctx) {
        return { isBlank: true, averageBrightness: 0, uniqueColors: 0 };
      }
      if (canvas) {
        ctx.drawImage(canvas, 0, 0, width, height);
      } else {
        ctx.fillStyle = getComputedStyle(document.body).backgroundColor || "white";
        ctx.fillRect(0, 0, width, height);
      }
      const data = ctx.getImageData(0, 0, width, height).data;
      let brightness = 0;
      const colors = new Set<string>();
      for (let index = 0; index < data.length; index += 4) {
        const r = data[index];
        const g = data[index + 1];
        const b = data[index + 2];
        brightness += (r + g + b) / 3;
        if (index % 16 === 0) {
          colors.add(`${r >> 4}-${g >> 4}-${b >> 4}`);
        }
      }
      const averageBrightness = brightness / (data.length / 4);
      const uniqueColors = colors.size;
      return {
        averageBrightness,
        uniqueColors,
        isBlank: uniqueColors <= 2 || averageBrightness <= 2 || averageBrightness >= 252,
      };
    });

    const missingEvents = requiredEvents.filter((event) => !events.includes(event));
    const errors = [
      ...pageErrors.map((error) => `Page error: ${error}`),
      ...failedRequests.map((request) => `Request failed: ${request.url} ${request.failure}`),
      ...missingEvents.map((event) => `Missing runtime event: ${event}`),
    ];
    if (pixelSample.isBlank) {
      errors.push(`Runtime canvas/page appears blank. brightness=${pixelSample.averageBrightness.toFixed(2)} uniqueColors=${pixelSample.uniqueColors}`);
    }

    const screenshot = await page.screenshot({ fullPage: false });
    return {
      ok: errors.length === 0,
      events,
      console: consoleEntries,
      pageErrors,
      failedRequests,
      missingEvents,
      screenshotPath,
      screenshotDataUrl: `data:image/png;base64,${screenshot.toString("base64")}`,
      pixelSample,
      errors,
    };
  } catch (error) {
    return {
      ok: false,
      events,
      console: consoleEntries,
      pageErrors,
      failedRequests,
      missingEvents: requiredEvents.filter((event) => !events.includes(event)),
      screenshotPath,
      pixelSample: { isBlank: true, averageBrightness: 0, uniqueColors: 0 },
      errors: [error instanceof Error ? error.message : "Runtime probe failed."],
    };
  } finally {
    await browser.close();
  }
}
