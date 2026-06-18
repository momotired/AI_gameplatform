import { readFile } from "node:fs/promises";
import path from "node:path";
import { storageService } from "@/lib/storage";

export async function getBundleAspectRatio(bundleKey?: string | null, bundleUrl?: string | null) {
  try {
    const html = bundleKey
      ? (await storageService.getObject(bundleKey)).toString("utf8")
      : await readPublicUrl(bundleUrl);
    if (!html) {
      return null;
    }

    const canvasMatch = html.match(/<canvas\b[^>]*>/i);
    if (!canvasMatch) {
      return null;
    }

    const width = Number(canvasMatch[0].match(/\bwidth=["']?(\d+)/i)?.[1] ?? 0);
    const height = Number(canvasMatch[0].match(/\bheight=["']?(\d+)/i)?.[1] ?? 0);
    if (width > 0 && height > 0) {
      return width / height;
    }
  } catch {
    return null;
  }

  return null;
}

async function readPublicUrl(bundleUrl?: string | null) {
  if (!bundleUrl?.startsWith("/")) {
    return null;
  }
  return readFile(path.join(process.cwd(), "public", bundleUrl), "utf8");
}
