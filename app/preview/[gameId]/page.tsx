import { ArrowLeft } from "lucide-react";
import { notFound, redirect } from "next/navigation";
import { LinkButton } from "@/components/Button";
import { GameFrame } from "@/components/GameFrame";
import { ModifyGameForm } from "@/components/ModifyGameForm";
import { PageContainer } from "@/components/PageContainer";
import { PreviewActions } from "@/components/PreviewActions";
import { StatusBadge } from "@/components/StatusBadge";
import { canManageGame, getCurrentUser } from "@/lib/auth";
import type { EditSpecV1 } from "@/lib/contracts/edit-spec";
import type { GameSpecV1 } from "@/lib/contracts/game-spec";
import { prisma } from "@/lib/db";
import { getBundleAspectRatio } from "@/lib/game-runtime";
import { storageService } from "@/lib/storage";
import { artifactDisplayUrl } from "@/lib/storage/public-url";

type PreviewPageProps = {
  params: Promise<{ gameId: string }>;
};

export const dynamic = "force-dynamic";

export default async function PreviewPage({ params }: PreviewPageProps) {
  const { gameId } = await params;
  const user = await getCurrentUser();

  if (!user) {
    redirect("/login");
  }

  const game = await prisma.game.findUnique({
    where: { id: gameId },
    select: {
      id: true,
      creatorId: true,
      title: true,
      description: true,
      prompt: true,
      genre: true,
      style: true,
      status: true,
      sourceType: true,
      bundleUrl: true,
      bundleKey: true,
      manifestUrl: true,
      manifestKey: true,
      gameSpecUrl: true,
      gameSpecKey: true,
      editSpecUrl: true,
      editSpecKey: true,
      storageProvider: true,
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

  if (!canManageGame(user, game.creatorId)) {
    return (
      <PageContainer className="max-w-3xl">
        <div className="rounded-lg border border-slate-200 bg-white p-8 shadow-sm">
          <h1 className="text-2xl font-bold text-slate-950">You do not have access to preview this game.</h1>
          <p className="mt-2 text-sm text-slate-600">Only the creator can preview this game.</p>
          <LinkButton href="/" variant="secondary" className="mt-6">
            <ArrowLeft size={16} />
            Back home
          </LinkButton>
        </div>
      </PageContainer>
    );
  }

  const aspectRatio = await getBundleAspectRatio(game.bundleKey, game.bundleUrl);
  const gameSpec = await readJsonObject<GameSpecV1>(game.gameSpecKey);
  const editSpec = await readJsonObject<EditSpecV1>(game.editSpecKey);
  const bundleDisplayUrl = artifactDisplayUrl({ key: game.bundleKey, url: game.bundleUrl });
  const manifestDisplayUrl = artifactDisplayUrl({ key: game.manifestKey, url: game.manifestUrl });
  const gameSpecDisplayUrl = artifactDisplayUrl({ key: game.gameSpecKey, url: game.gameSpecUrl });
  const editSpecDisplayUrl = artifactDisplayUrl({ key: game.editSpecKey, url: game.editSpecUrl });

  return (
    <PageContainer className="space-y-6 xl:h-[calc(100vh-4rem)] xl:overflow-hidden xl:py-6">
      <LinkButton href="/my-games" variant="ghost" className="px-0 hover:bg-transparent">
        <ArrowLeft size={16} />
        Back to My Games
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
          <PreviewActions gameId={game.id} status={game.status} />

          <div className="grid gap-3 text-sm sm:grid-cols-2">
            <div className="rounded-md bg-slate-50 p-3">
              <div className="font-semibold text-slate-500">Genre</div>
              <div className="mt-1 text-slate-950">{game.genre}</div>
            </div>
            <div className="rounded-md bg-slate-50 p-3">
              <div className="font-semibold text-slate-500">Style</div>
              <div className="mt-1 text-slate-950">{game.style}</div>
            </div>
            <div className="rounded-md bg-slate-50 p-3">
              <div className="font-semibold text-slate-500">Play count</div>
              <div className="mt-1 text-slate-950">{game.playCount} plays</div>
            </div>
            <div className="rounded-md bg-slate-50 p-3">
              <div className="font-semibold text-slate-500">Preview access</div>
              <div className="mt-1 text-slate-950">{user.role}</div>
            </div>
            <div className="rounded-md bg-slate-50 p-3">
              <div className="font-semibold text-slate-500">Source type</div>
              <div className="mt-1 text-slate-950">{game.sourceType}</div>
            </div>
            <div className="rounded-md bg-slate-50 p-3">
              <div className="font-semibold text-slate-500">Manifest</div>
              {manifestDisplayUrl ? (
                <a href={manifestDisplayUrl} target="_blank" rel="noreferrer" className="mt-1 inline-block break-all text-cyan-700 hover:underline">
                  {manifestDisplayUrl}
                </a>
              ) : (
                <div className="mt-1 text-slate-950">Missing</div>
              )}
            </div>
            <div className="rounded-md bg-slate-50 p-3">
              <div className="font-semibold text-slate-500">GameSpec</div>
              {gameSpecDisplayUrl ? (
                <a href={gameSpecDisplayUrl} target="_blank" rel="noreferrer" className="mt-1 inline-block break-all text-cyan-700 hover:underline">
                  {gameSpecDisplayUrl}
                </a>
              ) : (
                <div className="mt-1 text-slate-950">Missing</div>
              )}
            </div>
            <div className="rounded-md bg-slate-50 p-3">
              <div className="font-semibold text-slate-500">EditSpec</div>
              {editSpecDisplayUrl ? (
                <a href={editSpecDisplayUrl} target="_blank" rel="noreferrer" className="mt-1 inline-block break-all text-cyan-700 hover:underline">
                  {editSpecDisplayUrl}
                </a>
              ) : (
                <div className="mt-1 text-slate-950">Missing</div>
              )}
            </div>
          </div>

          {gameSpec ? (
            <div className="rounded-md bg-emerald-50 p-3 text-sm text-emerald-950">
              <div className="font-semibold">GameSpec</div>
              <p className="mt-1 leading-6">{gameSpec.description}</p>
              <div className="mt-2 text-xs text-emerald-800">
                Core loop: {gameSpec.coreLoop}
              </div>
              <div className="mt-1 text-xs text-emerald-800">
                Controls: {gameSpec.controls.join(", ")}
              </div>
            </div>
          ) : null}

          {game.prompt ? (
            <div className="rounded-md bg-cyan-50 p-3 text-sm text-cyan-900">
              <div className="font-semibold">Prompt</div>
              <p className="mt-1 leading-6">{game.prompt}</p>
            </div>
          ) : null}

          <ModifyGameForm gameId={game.id} editSpec={editSpec} />
        </div>

        <div className="min-w-0 xl:sticky xl:top-24">
          <GameFrame src={bundleDisplayUrl} title={`${game.title} preview`} aspectRatio={aspectRatio} showRuntimeLogs />
        </div>
      </section>
    </PageContainer>
  );
}

async function readJsonObject<T>(storageKey?: string | null): Promise<T | null> {
  if (!storageKey) {
    return null;
  }
  try {
    return JSON.parse((await storageService.getObject(storageKey)).toString("utf8")) as T;
  } catch {
    return null;
  }
}
