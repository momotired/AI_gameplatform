import { LinkButton } from "@/components/Button";
import { GameGrid } from "@/components/GameGrid";
import { PageContainer } from "@/components/PageContainer";
import { HomeFilters } from "@/features/home/HomeFilters";
import { getDictionary } from "@/lib/i18n";
import { gameService } from "@/services/game-service";

export const dynamic = "force-dynamic";

type HomePageProps = {
  searchParams: Promise<{
    q?: string;
    tag?: string;
    genre?: string;
    style?: string;
  }>;
};

export default async function HomePage({ searchParams }: HomePageProps) {
  const filters = await searchParams;
  const [games, dictionary] = await Promise.all([
    gameService.listPublishedGames(filters),
    getDictionary(),
  ]);

  return (
    <PageContainer className="space-y-10">
      <section className="grid gap-8 py-8 lg:grid-cols-[1.2fr_0.8fr] lg:items-center">
        <div className="space-y-6">
          <div className="inline-flex rounded-full border border-cyan-200 bg-white px-3 py-1 text-sm font-semibold text-cyan-700 shadow-sm">
            {dictionary.home.badge}
          </div>
          <div className="space-y-4">
            <h1 className="max-w-3xl text-4xl font-black tracking-normal text-slate-950 sm:text-5xl">
              {dictionary.home.title}
            </h1>
            <p className="max-w-2xl text-lg leading-8 text-slate-600">
              {dictionary.home.subtitle}
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <LinkButton href="/create">{dictionary.home.startCreating}</LinkButton>
            <LinkButton href="/my-games" variant="secondary">
              {dictionary.home.myGames}
            </LinkButton>
          </div>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-6 shadow-sm">
          <div className="grid grid-cols-2 gap-3">
            {dictionary.home.steps.map((label) => (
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
            <h2 className="text-2xl font-bold text-slate-950">{dictionary.home.publishedGames}</h2>
            <p className="mt-1 text-sm text-slate-600">{dictionary.home.publishedSubtitle}</p>
          </div>
        </div>

        <HomeFilters filters={filters} dictionary={dictionary.filters} />
        <GameGrid games={games} dictionary={dictionary.gameCard} emptyMessage={dictionary.home.noGames} />
      </section>
    </PageContainer>
  );
}
