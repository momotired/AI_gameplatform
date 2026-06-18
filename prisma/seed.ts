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

  await prisma.game.deleteMany({
    where: { creatorId: demoUser.id },
  });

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
        bundleUrl: "/storage/games/space-dodge/index.html",
        manifestUrl: "/storage/games/space-dodge/manifest.json",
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
        bundleUrl: "/storage/games/coin-collector/index.html",
        manifestUrl: "/storage/games/coin-collector/manifest.json",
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
        bundleUrl: "/storage/games/neon-shooter/index.html",
        manifestUrl: "/storage/games/neon-shooter/manifest.json",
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
