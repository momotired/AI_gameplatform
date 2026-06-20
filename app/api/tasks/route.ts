import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { startGeneration } from "@/lib/platform/generation";
import { storageService } from "@/lib/storage";
import { createTaskLog } from "@/lib/task-logs";
import { classifyAssetType, safeStorageName } from "@/lib/utils";
import { getStringField, genres, styles } from "@/lib/validations";

export async function POST(request: Request) {
  try {
    const user = await getCurrentUser();

    if (!user) {
      return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
    }

    const body = await readTaskRequest(request);
    const title = getStringField(body.title);
    const prompt = getStringField(body.prompt);
    const genre = getStringField(body.genre);
    const style = getStringField(body.style);

    if (!title) {
      return NextResponse.json({ error: "Game title is required." }, { status: 400 });
    }
    if (prompt.length < 10) {
      return NextResponse.json({ error: "Game idea prompt must be at least 10 characters." }, { status: 400 });
    }
    if (!genres.includes(genre as (typeof genres)[number])) {
      return NextResponse.json({ error: "Invalid genre." }, { status: 400 });
    }
    if (!styles.includes(style as (typeof styles)[number])) {
      return NextResponse.json({ error: "Invalid style." }, { status: 400 });
    }

    const task = await prisma.generationTask.create({
      data: {
        userId: user.id,
        prompt: JSON.stringify({
          title,
          prompt,
          genre,
          style,
          assets: body.files.map((file) => ({
            filename: file.name,
            mimeType: file.type || "application/octet-stream",
            size: file.size,
            type: classifyAssetType(file.type || "application/octet-stream", file.name),
            status: "uploaded",
          })),
        }),
        status: "pending",
        progress: 0,
        currentStep: "queued",
        taskType: "create",
        logs: JSON.stringify([createTaskLog("queued", `Task created with ${body.files.length} uploaded asset(s).`)]),
      },
      select: {
        id: true,
      },
    });

    let assets: Awaited<ReturnType<typeof saveTaskAssets>>;
    try {
      assets = await saveTaskAssets(task.id, user.id, body.files);
    } catch (error) {
      const message = storageErrorMessage(error);
      await prisma.generationTask.update({
        where: { id: task.id },
        data: {
          status: "failed",
          currentStep: "uploadAssets",
          progress: 100,
          errorMessage: message,
          errorCategory: "storage_error",
          failedNode: "uploadAssets",
          retryAvailable: true,
          logs: JSON.stringify([
            createTaskLog("queued", `Task created with ${body.files.length} uploaded asset(s).`),
            createTaskLog("uploadAssets", `Asset upload failed: ${message}`, "error"),
          ]),
          finishedAt: new Date(),
        },
      });
      return NextResponse.json({ error: message, task }, { status: 503 });
    }
    if (assets.length > 0) {
      await prisma.generationTask.update({
        where: { id: task.id },
        data: {
          prompt: JSON.stringify({
            title,
            prompt,
            genre,
            style,
            assetIds: assets.map((asset) => asset.id),
            assets: assets.map((asset) => ({
              id: asset.id,
              filename: asset.filename,
              mimeType: asset.mimeType,
              size: asset.size,
              type: asset.type,
              url: asset.url,
              storageKey: asset.storageKey,
              storageProvider: asset.storageProvider,
              status: asset.status,
            })),
          }),
        },
      });
    }

    queueMicrotask(() => {
      void startGeneration(task.id).catch((error) => {
        console.error("Generation failed to start", error);
      });
    });

    return NextResponse.json({ task });
  } catch (error) {
    console.error("Failed to create generation task", error);
    return NextResponse.json({ error: routeErrorMessage(error) }, { status: 500 });
  }
}

async function readTaskRequest(request: Request) {
  const contentType = request.headers.get("content-type") ?? "";

  if (contentType.includes("multipart/form-data")) {
    const formData = await request.formData();
    return {
      title: formData.get("title"),
      prompt: formData.get("prompt"),
      genre: formData.get("genre"),
      style: formData.get("style"),
      files: formData.getAll("assets").filter((value): value is File => value instanceof File && value.size > 0),
    };
  }

  const body = (await request.json()) as {
    title?: unknown;
    prompt?: unknown;
    genre?: unknown;
    style?: unknown;
  };

  return {
    ...body,
    files: [] as File[],
  };
}

async function saveTaskAssets(taskId: string, userId: string, files: File[]) {
  const assets = [];

  for (const file of files) {
    const bytes = Buffer.from(await file.arrayBuffer());
    const filename = file.name || "upload";
    const mimeType = file.type || "application/octet-stream";
    const type = classifyAssetType(mimeType, filename);
    const stored = await storageService.putObject({
      key: `assets/tasks/${taskId}/${Date.now()}-${safeStorageName(filename)}`,
      content: bytes,
      contentType: mimeType,
    });

    const asset = await prisma.asset.create({
      data: {
        userId,
        taskId,
        type,
        url: stored.url,
        storageKey: stored.key,
        storageProvider: stored.provider,
        filename,
        mimeType,
        size: file.size,
        status: "uploaded",
        metadata: JSON.stringify({
          source: "create-upload",
        }),
      },
      select: {
        id: true,
        filename: true,
        mimeType: true,
        size: true,
        type: true,
        url: true,
        storageKey: true,
        storageProvider: true,
        status: true,
      },
    });
    assets.push(asset);
  }

  return assets;
}

function storageErrorMessage(error: unknown) {
  const code = typeof error === "object" && error && "code" in error ? String((error as { code?: unknown }).code) : "";
  if (code === "ECONNREFUSED") {
    return "Object storage is unavailable. Start MinIO or update STORAGE_ENDPOINT in .env.";
  }
  return error instanceof Error ? `Failed to upload assets: ${error.message}` : "Failed to upload assets.";
}

function routeErrorMessage(error: unknown) {
  if (error instanceof Error) {
    return error.message;
  }
  return "Failed to create generation task.";
}
