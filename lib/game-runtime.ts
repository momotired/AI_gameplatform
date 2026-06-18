import { readFile } from "node:fs/promises";
import path from "node:path";

export async function getBundleAspectRatio(bundleUrl?: string | null) {
  if (!bundleUrl || !bundleUrl.startsWith("/")) {
    return null;
  }

  try {
    const indexPath = path.join(process.cwd(), "public", bundleUrl);
    const html = await readFile(indexPath, "utf8");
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
