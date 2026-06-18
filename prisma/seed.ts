import { PrismaClient } from "@prisma/client";
import { hash } from "bcryptjs";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { storageService } from "../lib/storage";

const prisma = new PrismaClient();

async function main() {
  const passwordHash = await hash("123456", 12);

  const demoUser = await prisma.user.upsert({
    where: { email: "demo@example.com" },
    update: {
      nickname: "Demo Creator",
      passwordHash,
      role: "USER",
    },
    create: {
      email: "demo@example.com",
      nickname: "Demo Creator",
      passwordHash,
      role: "USER",
    },
  });

  await prisma.user.upsert({
    where: { email: "admin@example.com" },
    update: {
      nickname: "Platform Admin",
      passwordHash,
      role: "ADMIN",
    },
    create: {
      email: "admin@example.com",
      nickname: "Platform Admin",
      passwordHash,
      role: "ADMIN",
    },
  });

  const existingDemoGames = await prisma.game.findMany({
    where: { creatorId: demoUser.id },
    select: { id: true },
  });
  const existingDemoGameIds = existingDemoGames.map((game) => game.id);

  if (existingDemoGameIds.length > 0) {
    await prisma.game.updateMany({
      where: { id: { in: existingDemoGameIds } },
      data: { currentVersionId: null },
    });
    await prisma.gameLike.deleteMany({
      where: { gameId: { in: existingDemoGameIds } },
    });
    await prisma.gameFavorite.deleteMany({
      where: { gameId: { in: existingDemoGameIds } },
    });
    await prisma.asset.deleteMany({
      where: { gameId: { in: existingDemoGameIds } },
    });
    await prisma.asset.deleteMany({
      where: { userId: demoUser.id, taskId: null, gameId: null },
    });
    await prisma.generationTask.deleteMany({
      where: { gameId: { in: existingDemoGameIds } },
    });
    await prisma.gameVersion.deleteMany({
      where: { gameId: { in: existingDemoGameIds } },
    });
    await prisma.game.deleteMany({
      where: { id: { in: existingDemoGameIds } },
    });
  }

  const games = [
    {
      key: "space-dodge",
      data: {
        creatorId: demoUser.id,
        title: "Space Dodge",
        description: "Dodge drifting asteroids and survive as long as possible in deep space.",
        prompt: "Create a space dodge game where the player avoids asteroids.",
        genre: "dodge",
        style: "pixel",
        status: "published",
        sourceType: "seed",
        tags: JSON.stringify(["arcade", "space"]),
        bundleUrl: "/generated-games/space-dodge/index.html",
        manifestUrl: "/generated-games/space-dodge/manifest.json",
        publishedAt: new Date(),
      },
    },
    {
      key: "coin-collector",
      data: {
        creatorId: demoUser.id,
        title: "Coin Collector",
        description: "Collect coins across a cheerful arcade arena before the timer runs out.",
        prompt: "Create a coin collection game with simple movement and a timer.",
        genre: "collect",
        style: "cartoon",
        status: "published",
        sourceType: "seed",
        tags: JSON.stringify(["arcade", "casual"]),
        bundleUrl: "/generated-games/coin-collector/index.html",
        manifestUrl: "/generated-games/coin-collector/manifest.json",
        publishedAt: new Date(),
      },
    },
    {
      key: "neon-shooter",
      data: {
        creatorId: demoUser.id,
        title: "Neon Shooter",
        description: "A neon arena shooter prototype waiting for the runtime milestone.",
        prompt: "Create a neon shooter game with waves of enemies.",
        genre: "shooter",
        style: "neon",
        status: "draft",
        sourceType: "seed",
        tags: JSON.stringify(["action", "neon"]),
        bundleUrl: "/generated-games/neon-shooter/index.html",
        manifestUrl: "/generated-games/neon-shooter/manifest.json",
      },
    },
    {
      key: "ai-neon-shooter",
      data: {
        creatorId: demoUser.id,
        title: "AI Neon Shooter",
        description: "A published generated-game example kept for acceptance demos and runtime evidence.",
        prompt: "Create a neon shooter game from a prompt and publish it as an AI generated demo.",
        genre: "shooter",
        style: "neon",
        status: "published",
        sourceType: "generated",
        tags: JSON.stringify(["generated", "prompt", "acceptance"]),
        bundleUrl: "/generated-games/neon-shooter/index.html",
        manifestUrl: "/generated-games/neon-shooter/manifest.json",
        publishedAt: new Date(),
      },
    },
  ];

  for (const seedGame of games) {
    const bundle = await seedBundle(seedGame.key);
    const game = await prisma.game.create({
      data: {
        ...seedGame.data,
        bundleUrl: bundle.bundleUrl,
        bundleKey: bundle.bundleKey,
        manifestUrl: bundle.manifestUrl,
        manifestKey: bundle.manifestKey,
        storageProvider: bundle.storageProvider,
      },
    });

    const version = await prisma.gameVersion.create({
      data: {
        gameId: game.id,
        version: 1,
        title: game.title,
        prompt: game.prompt,
        bundleUrl: game.bundleUrl,
        bundleKey: game.bundleKey,
        manifestUrl: game.manifestUrl,
        manifestKey: game.manifestKey,
        storageProvider: game.storageProvider,
        sourceType: game.sourceType,
        notes: "Seed version placeholder.",
      },
    });

    await prisma.game.update({
      where: { id: game.id },
      data: { currentVersionId: version.id },
    });
  }
}

async function seedBundle(gameKey: string) {
  const sourceKey = gameKey === "ai-neon-shooter" ? "neon-shooter" : gameKey;
  const baseKey = `games/seed/${gameKey}`;
  const files = ["index.html", "main.js", "style.css", "manifest.json"];
  let bundleUrl = "";
  let bundleKey = "";
  let manifestUrl = "";
  let manifestKey = "";

  for (const fileName of files) {
    const content = await readFile(path.join(process.cwd(), "public", "generated-games", sourceKey, fileName));
    const stored = await storageService.putObject({
      key: `${baseKey}/${fileName}`,
      content,
      contentType: contentTypeFor(fileName),
    });
    if (fileName === "index.html") {
      bundleUrl = stored.url;
      bundleKey = stored.key;
    }
    if (fileName === "manifest.json") {
      manifestUrl = stored.url;
      manifestKey = stored.key;
    }
  }

  return {
    bundleUrl,
    bundleKey,
    manifestUrl,
    manifestKey,
    storageProvider: storageService.getProvider(),
  };
}

function contentTypeFor(fileName: string) {
  if (fileName.endsWith(".html")) return "text/html; charset=utf-8";
  if (fileName.endsWith(".js")) return "application/javascript; charset=utf-8";
  if (fileName.endsWith(".css")) return "text/css; charset=utf-8";
  if (fileName.endsWith(".json")) return "application/json; charset=utf-8";
  return "application/octet-stream";
}

main()
  .then(async () => {
    await prisma.$disconnect();
  })
  .catch(async (error) => {
    console.error(error);
    await prisma.$disconnect();
    process.exit(1);
  });
