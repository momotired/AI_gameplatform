import { GameCard } from "@/components/GameCard";
import { LinkButton } from "@/components/Button";
import { EmptyState } from "@/components/EmptyState";
import { PageContainer } from "@/components/PageContainer";
import { prisma } from "@/lib/db";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const games = await prisma.game.findMany({
    where: { status: "published" },
    orderBy: [{ publishedAt: "desc" }, { createdAt: "desc" }],
    select: {
      id: true,
      title: true,
      description: true,
      genre: true,
      style: true,
      status: true,
      coverUrl: true,
      bundleUrl: true,
      manifestUrl: true,
      tags: true,
      sourceType: true,
      publishedAt: true,
      playCount: true,
      creator: {
        select: {
          nickname: true,
        },
      },
    },
  });

  return (
    <PageContainer className="space-y-10">
      <section className="grid gap-8 py-8 lg:grid-cols-[1.2fr_0.8fr] lg:items-center">
        <div className="space-y-6">
          <div className="inline-flex rounded-full border border-cyan-200 bg-white px-3 py-1 text-sm font-semibold text-cyan-700 shadow-sm">
            AI Native game platform MVP
          </div>
          <div className="space-y-4">
            <h1 className="max-w-3xl text-4xl font-black tracking-normal text-slate-950 sm:text-5xl">
              Create and play AI-generated mini games
            </h1>
            <p className="max-w-2xl text-lg leading-8 text-slate-600">
              Turn your idea into a playable web game.
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <LinkButton href="/create">Start creating</LinkButton>
            <LinkButton href="/my-games" variant="secondary">
              My Games
            </LinkButton>
          </div>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-6 shadow-sm">
          <div className="grid grid-cols-2 gap-3">
            {["Prompt", "Generate", "Publish", "Play"].map((label) => (
              <div key={label} className="rounded-md bg-slate-50 p-4">
                <div className="text-sm font-semibold text-slate-500">{label}</div>
                <div className="mt-3 h-2 rounded-full bg-cyan-500" />
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="space-y-5">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="text-2xl font-bold text-slate-950">Published games</h2>
            <p className="mt-1 text-sm text-slate-600">Playable demos and placeholders from the community.</p>
          </div>
        </div>

        {games.length > 0 ? (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {games.map((game) => (
              <GameCard key={game.id} game={game} />
            ))}
          </div>
        ) : (
          <EmptyState message="No published games yet." />
        )}
      </section>
    </PageContainer>
  );
}
