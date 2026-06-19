import { redirect } from "next/navigation";
import { MyGamesList } from "@/components/MyGamesList";
import { PageContainer } from "@/components/PageContainer";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { getDictionary } from "@/lib/i18n";
import { displayStorageUrl } from "@/lib/storage/public-url";

export const dynamic = "force-dynamic";

export default async function MyGamesPage() {
  const [user, dictionary] = await Promise.all([getCurrentUser(), getDictionary()]);

  if (!user) {
    redirect("/login");
  }

  const games = await prisma.game.findMany({
    where: { creatorId: user.id },
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      title: true,
      description: true,
      genre: true,
      style: true,
      status: true,
      coverUrl: true,
      tags: true,
      sourceType: true,
      publishedAt: true,
      bundleUrl: true,
      manifestUrl: true,
      playCount: true,
      createdAt: true,
    },
  });

  const displayGames = games.map((game) => ({
    ...game,
    coverUrl: displayStorageUrl(game.coverUrl),
  }));

  return (
    <PageContainer className="space-y-6">
      <div>
        <h1 className="text-3xl font-black text-slate-950">{dictionary.myGames.title}</h1>
        <p className="mt-2 text-sm text-slate-600">{dictionary.myGames.subtitlePrefix} {user.nickname}</p>
      </div>
      <MyGamesList initialGames={displayGames} />
    </PageContainer>
  );
}
