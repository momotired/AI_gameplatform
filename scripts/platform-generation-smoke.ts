process.env.STORAGE_PROVIDER = "local";
process.env.STORAGE_PUBLIC_BASE_URL = "/storage";
process.env.ALLOW_TEMPLATE_FALLBACK = "true";
process.env.KEEP_AGENT_WORKSPACE = "true";
process.env.OPENAI_API_KEY = "";
process.env.OPENAI_TIMEOUT_MS = "5000";

async function main() {
  const { prisma } = await import("@/lib/db");
  process.env.STORAGE_PROVIDER = "local";
  process.env.STORAGE_PUBLIC_BASE_URL = "/storage";
  process.env.ALLOW_TEMPLATE_FALLBACK = "true";
  process.env.OPENAI_API_KEY = "";
  const { startGeneration } = await import("@/lib/platform/generation");
  try {
    const suffix = Date.now();
    const user = await prisma.user.upsert({
      where: { email: "agent-smoke@example.test" },
      update: {},
      create: {
        email: "agent-smoke@example.test",
        passwordHash: "smoke-test-only",
        nickname: "Agent Smoke",
      },
    });

    const task = await prisma.generationTask.create({
      data: {
        userId: user.id,
        prompt: JSON.stringify({
          title: `Agent Smoke ${suffix}`,
          prompt: "Create a playable neon dodge game with score, restart, visible first render, and runtime events.",
          genre: "dodge",
          style: "neon",
          taskType: "create",
          assets: [],
        }),
        status: "pending",
        progress: 0,
        currentStep: "queued",
        taskType: "create",
        logs: "[]",
      },
    });

    await startGeneration(task.id);

    const result = await prisma.generationTask.findUnique({
      where: { id: task.id },
      select: {
        id: true,
        status: true,
        progress: true,
        currentStep: true,
        gameId: true,
        versionId: true,
        bundleUrl: true,
        bundleKey: true,
        manifestUrl: true,
        manifestKey: true,
        gameSpecUrl: true,
        editSpecUrl: true,
        errorMessage: true,
        logs: true,
      },
    });

    if (!result) {
      throw new Error("Smoke task disappeared.");
    }
    if (result.status !== "success" || !result.gameId || !result.versionId || !result.bundleKey || !result.manifestKey) {
      throw new Error(`Platform generation smoke failed: ${JSON.stringify(result, null, 2)}`);
    }

    const [game, version] = await Promise.all([
      prisma.game.findUnique({ where: { id: result.gameId } }),
      prisma.gameVersion.findUnique({ where: { id: result.versionId } }),
    ]);

    if (!game || !version) {
      throw new Error("Generated game or version was not persisted.");
    }

    const logs = JSON.parse(result.logs) as Array<{ stage?: string; message?: string }>;
    const stages = new Set(logs.map((log) => log.stage).filter(Boolean));
    for (const stage of ["brainstormNode", "designGameSpecNode", "generateCodeNode", "safetyCheckNode", "testRuntimeNode", "packageArtifactNode"]) {
      if (!stages.has(stage)) {
        throw new Error(`Expected task logs to include ${stage}.`);
      }
    }

    console.log(JSON.stringify({
      success: true,
      taskId: result.id,
      gameId: result.gameId,
      versionId: result.versionId,
      bundleUrl: result.bundleUrl,
      manifestUrl: result.manifestUrl,
      gameSpecUrl: result.gameSpecUrl,
      editSpecUrl: result.editSpecUrl,
      bundleKey: result.bundleKey,
      manifestKey: result.manifestKey,
    }, null, 2));
  } finally {
    await prisma.$disconnect();
  }
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  });
