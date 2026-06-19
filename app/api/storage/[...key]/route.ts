import { NextResponse } from "next/server";
import { storageService } from "@/lib/storage";

type RouteContext = {
  params: Promise<{ key: string[] }>;
};

const contentTypes: Record<string, string> = {
  webp: "image/webp",
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  gif: "image/gif",
  svg: "image/svg+xml",
  mp3: "audio/mpeg",
  wav: "audio/wav",
  ogg: "audio/ogg",
  mp4: "video/mp4",
  webm: "video/webm",
  html: "text/html; charset=utf-8",
  js: "text/javascript; charset=utf-8",
  css: "text/css; charset=utf-8",
  json: "application/json; charset=utf-8",
};

export async function GET(_request: Request, context: RouteContext) {
  const { key } = await context.params;
  const storageKey = key.join("/");

  if (!storageKey || storageKey.includes("..")) {
    return NextResponse.json({ error: "Invalid storage key." }, { status: 400 });
  }

  try {
    const content = await storageService.getObject(storageKey);
    return new Response(content, {
      headers: {
        "Content-Type": contentTypeForKey(storageKey),
        "Cache-Control": "public, max-age=31536000, immutable",
      },
    });
  } catch {
    return NextResponse.json({ error: "Object not found." }, { status: 404 });
  }
}

function contentTypeForKey(key: string) {
  const ext = key.split(".").pop()?.toLowerCase() ?? "";
  return contentTypes[ext] ?? "application/octet-stream";
}
