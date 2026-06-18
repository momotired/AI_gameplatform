import { PrismaClient } from "@prisma/client";
import { hash } from "bcryptjs";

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
    const game = await prisma.game.create({
      data: seedGame.data,
    });

    const version = await prisma.gameVersion.create({
      data: {
        gameId: game.id,
        version: 1,
        title: game.title,
        prompt: game.prompt,
        bundleUrl: game.bundleUrl,
        manifestUrl: game.manifestUrl,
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

main()
  .then(async () => {
    await prisma.$disconnect();
  })
  .catch(async (error) => {
    console.error(error);
    await prisma.$disconnect();
    process.exit(1);
  });
