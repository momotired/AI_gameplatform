import { mkdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { checkGeneratedFiles, normalizeGeneratedPath } from "@/lib/agent/checker";
import { OpenAICompatibleClient } from "@/lib/agent/llm-client";
import { generateTemplateBundle } from "@/lib/agent/template-agent";
import type { AgentGameInput, GeneratedGameBundle } from "@/lib/agent/types";
import { prisma } from "@/lib/db";
import { storageService } from "@/lib/storage";

const maxFixAttempts = 2;

export async function runGenerationTask(taskId: string) {
  const task = await prisma.generationTask.findUnique({
    where: { id: taskId },
    select: {
      id: true,
      userId: true,
      prompt: true,
      logs: true,
    },
  });

  if (!task) {
    return;
  }

  const payload = parseTaskPrompt(task.prompt);
  const input: AgentGameInput = {
    taskId: task.id,
    userId: task.userId,
    title: payload.title,
    prompt: payload.prompt,
    genre: payload.genre,
    style: payload.style,
  };

  const logs = parseLogs(task.logs);
  const tempDir = path.join(tmpdir(), `gameforge-agent-${task.id}`);

  try {
    await setTask(task.id, logs, {
      status: "analyzing",
      progress: 10,
      startedAt: new Date(),
    }, "Analyzing game request.");

    const llm = new OpenAICompatibleClient();
    let bundle: GeneratedGameBundle | null = null;
    let feedback = "";

    for (let attempt = 0; attempt <= maxFixAttempts; attempt += 1) {
      const fixing = attempt > 0;
      await setTask(task.id, logs, {
        status: fixing ? "fixing" : "generating",
        progress: fixing ? 45 + attempt * 10 : 25,
        retryCount: attempt,
      }, fixing ? `Regenerating files after validation failure, attempt ${attempt}.` : "Generating static game files.");

      bundle = await generateBundle(llm, input, feedback);
      for (const log of bundle.logs) {
        logs.push(log);
      }

      await writeTempFiles(tempDir, bundle);
      await setTask(task.id, logs, {
        status: "checking",
        progress: 60 + attempt * 10,
      }, "Running safety and syntax checks.");

      const check = await checkGeneratedFiles(bundle.files);
      if (check.ok) {
        logs.push("Validation passed.");
        break;
      }

      feedback = check.errors.join("\n");
      logs.push(`Validation failed: ${feedback}`);

      if (attempt === maxFixAttempts) {
        throw new Error(feedback);
      }
    }

    if (!bundle) {
      throw new Error("Generator did not produce files.");
    }

    await setTask(task.id, logs, {
      progress: 82,
    }, "Packaging game bundle into storage.");

    const slug = slugify(input.title);
    const baseKey = `games/generated/${task.id}-${slug}`;
    let bundleUrl = "";
    let manifestUrl = "";

    for (const file of bundle.files) {
      const normalizedPath = normalizeGeneratedPath(file.path);
      const stored = await storageService.putObject({
        key: `${baseKey}/${normalizedPath}`,
        content: file.content,
      });
      if (normalizedPath === "index.html") {
        bundleUrl = stored.url;
      }
      if (normalizedPath === "manifest.json") {
        manifestUrl = stored.url;
      }
    }

    if (!bundleUrl || !manifestUrl) {
      throw new Error("Bundle or manifest URL was not created.");
    }

    await setTask(task.id, logs, {
      progress: 90,
    }, "Creating draft game record.");

    const game = await prisma.game.create({
      data: {
        creatorId: input.userId,
        title: input.title,
        description: bundle.description,
        prompt: input.prompt,
        genre: input.genre,
        style: input.style,
        status: "draft",
        sourceType: "generated",
        tags: "[]",
        bundleUrl,
        manifestUrl,
      },
    });

    const version = await prisma.gameVersion.create({
      data: {
        gameId: game.id,
        version: 1,
        title: game.title,
        prompt: game.prompt,
        bundleUrl,
        manifestUrl,
        sourceType: "generated",
        notes: "Initial agent-generated version.",
      },
    });

    await prisma.game.update({
      where: { id: game.id },
      data: { currentVersionId: version.id },
    });

    await setTask(task.id, logs, {
      status: "success",
      progress: 100,
      gameId: game.id,
      bundleUrl,
      manifestUrl,
      finishedAt: new Date(),
      errorMessage: null,
    }, "Generation succeeded. Draft game is ready for preview.");
  } catch (error) {
    await setTask(task.id, logs, {
      status: "failed",
      progress: 100,
      errorMessage: error instanceof Error ? error.message : "Generation failed.",
      finishedAt: new Date(),
    }, "Generation failed.");
  } finally {
    await rm(tempDir, { recursive: true, force: true });
  }
}

async function generateBundle(
  llm: OpenAICompatibleClient,
  input: AgentGameInput,
  feedback: string,
) {
  if (llm.isConfigured()) {
    try {
      return await llm.generateGame(input, feedback || undefined);
    } catch (error) {
      return {
        ...generateTemplateBundle(input, feedback || "LLM generation failed; using template fallback."),
        logs: [
          `LLM generation failed: ${error instanceof Error ? error.message : "unknown error"}`,
          "Using controlled template fallback.",
        ],
      };
    }
  }

  return generateTemplateBundle(input, feedback || undefined);
}

async function writeTempFiles(tempDir: string, bundle: GeneratedGameBundle) {
  await rm(tempDir, { recursive: true, force: true });
  await mkdir(tempDir, { recursive: true });

  for (const file of bundle.files) {
    const normalizedPath = normalizeGeneratedPath(file.path);
    const fullPath = path.join(tempDir, normalizedPath);
    if (!fullPath.startsWith(tempDir)) {
      throw new Error(`Unsafe temp path: ${file.path}`);
    }
    await mkdir(path.dirname(fullPath), { recursive: true });
    await writeFile(fullPath, file.content);
  }
}

async function setTask(
  taskId: string,
  logs: string[],
  data: Parameters<typeof prisma.generationTask.update>[0]["data"],
  log?: string,
) {
  if (log) {
    logs.push(`${new Date().toISOString()} ${log}`);
  }
  await prisma.generationTask.update({
    where: { id: taskId },
    data: {
      ...data,
      logs: JSON.stringify(logs.slice(-200)),
    },
  });
}

function parseLogs(value: string) {
  try {
    const parsed = JSON.parse(value) as unknown;
    return Array.isArray(parsed) ? parsed.map(String) : [];
  } catch {
    return [];
  }
}

function parseTaskPrompt(value: string) {
  try {
    const parsed = JSON.parse(value) as {
      title?: string;
      prompt?: string;
      genre?: string;
      style?: string;
    };
    return {
      title: parsed.title || "Untitled Game",
      prompt: parsed.prompt || value,
      genre: parsed.genre || "dodge",
      style: parsed.style || "pixel",
    };
  } catch {
    return {
      title: "Untitled Game",
      prompt: value,
      genre: "dodge",
      style: "pixel",
    };
  }
}

function slugify(value: string) {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80) || "untitled-game";
}
