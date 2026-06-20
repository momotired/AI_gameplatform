import { prisma } from "@/lib/db";
import { storageProxyUrl } from "@/lib/storage/public-url";

type ArtifactFields = {
  bundleKey?: string | null;
  bundleUrl?: string | null;
  manifestKey?: string | null;
  manifestUrl?: string | null;
  gameSpecKey?: string | null;
  gameSpecUrl?: string | null;
  editSpecKey?: string | null;
  editSpecUrl?: string | null;
};

const write = process.argv.includes("--write");

async function main() {
  const [games, versions, tasks] = await Promise.all([
    prisma.game.findMany({ select: artifactSelect() }),
    prisma.gameVersion.findMany({ select: artifactSelect() }),
    prisma.generationTask.findMany({ select: artifactSelect() }),
  ]);

  const gameUpdates = games.map((record) => ({ id: record.id, data: repairData(record) })).filter((item) => hasChanges(item.data));
  const versionUpdates = versions.map((record) => ({ id: record.id, data: repairData(record) })).filter((item) => hasChanges(item.data));
  const taskUpdates = tasks.map((record) => ({ id: record.id, data: repairData(record) })).filter((item) => hasChanges(item.data));

  if (write) {
    await prisma.$transaction([
      ...gameUpdates.map((item) => prisma.game.update({ where: { id: item.id }, data: item.data })),
      ...versionUpdates.map((item) => prisma.gameVersion.update({ where: { id: item.id }, data: item.data })),
      ...taskUpdates.map((item) => prisma.generationTask.update({ where: { id: item.id }, data: item.data })),
    ]);
  }

  console.log(JSON.stringify({
    write,
    games: summarize(gameUpdates),
    versions: summarize(versionUpdates),
    tasks: summarize(taskUpdates),
  }, null, 2));
}

function artifactSelect() {
  return {
    id: true,
    bundleKey: true,
    bundleUrl: true,
    manifestKey: true,
    manifestUrl: true,
    gameSpecKey: true,
    gameSpecUrl: true,
    editSpecKey: true,
    editSpecUrl: true,
  } as const;
}

function repairData(record: ArtifactFields) {
  return {
    bundleUrl: repairedUrl(record.bundleKey, record.bundleUrl),
    manifestUrl: repairedUrl(record.manifestKey, record.manifestUrl),
    gameSpecUrl: repairedUrl(record.gameSpecKey, record.gameSpecUrl),
    editSpecUrl: repairedUrl(record.editSpecKey, record.editSpecUrl),
  };
}

function repairedUrl(key?: string | null, current?: string | null) {
  if (!key) {
    return undefined;
  }
  const next = storageProxyUrl(key);
  return current === next ? undefined : next;
}

function hasChanges(data: Record<string, string | undefined>) {
  return Object.values(data).some((value) => typeof value === "string");
}

function summarize(items: Array<{ id: string; data: Record<string, string | undefined> }>) {
  return {
    count: items.length,
    ids: items.map((item) => item.id).slice(0, 20),
  };
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
