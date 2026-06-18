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
    },
    create: {
      email: "demo@example.com",
      nickname: "Demo Creator",
      passwordHash,
    },
  });

  await prisma.game.deleteMany({
    where: { creatorId: demoUser.id },
  });

  await prisma.game.createMany({
    data: [
      {
        creatorId: demoUser.id,
        title: "Space Dodge",
        description: "Dodge drifting asteroids and survive as long as possible in deep space.",
        prompt: "Create a space dodge game where the player avoids asteroids.",
        genre: "dodge",
        style: "pixel",
        status: "published",
        publishedAt: new Date(),
      },
      {
        creatorId: demoUser.id,
        title: "Coin Collector",
        description: "Collect coins across a cheerful arcade arena before the timer runs out.",
        prompt: "Create a coin collection game with simple movement and a timer.",
        genre: "collect",
        style: "cartoon",
        status: "published",
        publishedAt: new Date(),
      },
      {
        creatorId: demoUser.id,
        title: "Neon Shooter",
        description: "A neon arena shooter prototype waiting for the runtime milestone.",
        prompt: "Create a neon shooter game with waves of enemies.",
        genre: "shooter",
        style: "neon",
        status: "draft",
      },
    ],
  });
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
