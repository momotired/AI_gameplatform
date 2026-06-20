import { ArrowLeft, ExternalLink, FileText, Gamepad2 } from "lucide-react";
import { notFound } from "next/navigation";
import { LinkButton } from "@/components/Button";
import { GameFrame } from "@/components/GameFrame";
import { PageContainer } from "@/components/PageContainer";
import { PlayCounter } from "@/components/PlayCounter";
import { StatusBadge } from "@/components/StatusBadge";
import { canPreviewGame, getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { getBundleAspectRatio } from "@/lib/game-runtime";
import { artifactDisplayUrl } from "@/lib/storage/public-url";

type PlayPageProps = {
  params: Promise<{ gameId: string }>;
};

export const dynamic = "force-dynamic";

export default async function PlayPage({ params }: PlayPageProps) {
  const { gameId } = await params;
  const user = await getCurrentUser();

  const game = await prisma.game.findUnique({
    where: { id: gameId },
    select: {
      id: true,
      creatorId: true,
      title: true,
      description: true,
      genre: true,
      style: true,
      status: true,
      bundleUrl: true,
      bundleKey: true,
      manifestUrl: true,
      manifestKey: true,
      storageProvider: true,
      sourceType: true,
      currentVersion: {
        select: {
          version: true,
          bundleUrl: true,
          bundleKey: true,
          manifestUrl: true,
          manifestKey: true,
          sourceType: true,
          storageProvider: true,
        },
      },
      playCount: true,
      creator: {
        select: {
          nickname: true,
        },
      },
    },
  });

  if (!game) {
    notFound();
  }

  if (!canPreviewGame(user, game)) {
    return (
      <PageContainer className="max-w-3xl">
        <div className="rounded-lg border border-slate-200 bg-white p-8 shadow-sm">
          <h1 className="text-2xl font-bold text-slate-950">This game is not published yet.</h1>
          <p className="mt-2 text-sm text-slate-600">Only the creator can open this draft.</p>
          <LinkButton href="/" variant="secondary" className="mt-6">
            <ArrowLeft size={16} />
            Back home
          </LinkButton>
        </div>
      </PageContainer>
    );
  }

  const published = game.status === "published";
  const aspectRatio = await getBundleAspectRatio(game.bundleKey, game.bundleUrl);
  const bundleDisplayUrl = artifactDisplayUrl({ key: game.bundleKey, url: game.bundleUrl });
  const manifestDisplayUrl = artifactDisplayUrl({ key: game.manifestKey, url: game.manifestUrl });

  return (
    <PageContainer className="space-y-6 xl:h-[calc(100vh-4rem)] xl:overflow-hidden xl:py-6">
      <LinkButton href="/" variant="ghost" className="px-0 hover:bg-transparent">
        <ArrowLeft size={16} />
        Back home
      </LinkButton>

      <section className="grid items-start gap-6 xl:h-[calc(100vh-10.5rem)] xl:grid-cols-[minmax(280px,0.48fr)_minmax(0,1.72fr)]">
        <div className="space-y-5 rounded-lg border border-slate-200 bg-white p-6 shadow-sm xl:max-h-full xl:overflow-y-auto xl:overscroll-contain">
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-3">
              <h1 className="text-3xl font-black text-slate-950">{game.title}</h1>
              <StatusBadge status={game.status} />
            </div>
            <p className="text-sm text-slate-600">By {game.creator.nickname}</p>
            <p className="leading-7 text-slate-700">{game.description}</p>
          </div>

          <div className="grid gap-3 text-sm sm:grid-cols-2">
            <div className="rounded-md bg-slate-50 p-3">
              <div className="font-semibold text-slate-500">Genre</div>
              <div className="mt-1 text-slate-950">{game.genre}</div>
            </div>
            <div className="rounded-md bg-slate-50 p-3">
              <div className="font-semibold text-slate-500">Style</div>
              <div className="mt-1 text-slate-950">{game.style}</div>
            </div>
            <div className="rounded-md bg-slate-50 p-3 sm:col-span-2">
              <div className="font-semibold text-slate-500">Play count</div>
              <div className="mt-1 inline-flex items-center gap-2 text-slate-950">
                <Gamepad2 size={16} />
                <PlayCounter gameId={game.id} initialPlayCount={game.playCount} published={published} />
              </div>
            </div>
          </div>

          <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
            <h2 className="text-sm font-bold text-slate-950">Runtime Source</h2>
            <div className="mt-3 grid gap-3 text-sm">
              <RuntimeRow label="bundleUrl" value={bundleDisplayUrl ?? "Missing"} href={bundleDisplayUrl} />
              <RuntimeRow label="manifestUrl" value={manifestDisplayUrl ?? "Missing"} href={manifestDisplayUrl} />
              <RuntimeRow label="sourceType" value={game.sourceType} />
              <RuntimeRow label="currentVersion" value={game.currentVersion?.version ? `v${game.currentVersion.version}` : "v1"} />
              <RuntimeRow label="storage provider" value={game.storageProvider} />
            </div>
            {manifestDisplayUrl ? (
              <LinkButton href={manifestDisplayUrl} variant="secondary" target="_blank" className="mt-4">
                <FileText size={16} />
                View Manifest
              </LinkButton>
            ) : null}
          </div>
        </div>

        <div className="min-w-0 xl:sticky xl:top-24">
          <GameFrame src={bundleDisplayUrl} title={game.title} aspectRatio={aspectRatio} />
        </div>
      </section>
    </PageContainer>
  );
}

function RuntimeRow({ label, value, href }: { label: string; value: string; href?: string | null }) {
  return (
    <div>
      <div className="font-semibold text-slate-500">{label}</div>
      {href ? (
        <a href={href} target="_blank" rel="noreferrer" className="mt-1 inline-flex max-w-full items-center gap-1 break-all font-medium text-cyan-700 hover:underline">
          {value}
          <ExternalLink size={13} />
        </a>
      ) : (
        <div className="mt-1 break-all text-slate-950">{value}</div>
      )}
    </div>
  );
}
