import { notFound, redirect } from "next/navigation";
import { PageContainer } from "@/components/PageContainer";
import { TaskStatusPanel } from "@/components/TaskStatusPanel";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/db";

type TaskPageProps = {
  params: Promise<{ taskId: string }>;
};

export const dynamic = "force-dynamic";

export default async function TaskPage({ params }: TaskPageProps) {
  const { taskId } = await params;
  const user = await getCurrentUser();

  if (!user) {
    redirect("/login");
  }

  const task = await prisma.generationTask.findUnique({
    where: { id: taskId },
    select: {
      id: true,
      userId: true,
      gameId: true,
      prompt: true,
      status: true,
      progress: true,
      currentStep: true,
      logs: true,
      errorMessage: true,
      attemptCount: true,
      bundleUrl: true,
      bundleKey: true,
      manifestUrl: true,
      manifestKey: true,
      storageProvider: true,
      versionId: true,
      taskType: true,
      assets: {
        select: {
          id: true,
          type: true,
          url: true,
          storageKey: true,
          storageProvider: true,
          filename: true,
          mimeType: true,
          size: true,
          status: true,
          analysis: {
            select: {
              summary: true,
              tags: true,
              metadata: true,
              semantic: true,
            },
          },
        },
        orderBy: { createdAt: "asc" },
      },
      game: {
        select: {
          id: true,
          title: true,
          status: true,
          sourceType: true,
          storageProvider: true,
        },
      },
      version: {
        select: {
          id: true,
          version: true,
          sourceType: true,
          storageProvider: true,
        },
      },
    },
  });

  if (!task) {
    notFound();
  }

  if (task.userId !== user.id && user.role !== "ADMIN") {
    return (
      <PageContainer className="max-w-3xl">
        <div className="rounded-lg border border-slate-200 bg-white p-8 shadow-sm">
          <h1 className="text-2xl font-bold text-slate-950">You do not have access to this task.</h1>
          <p className="mt-2 text-sm text-slate-600">Only the task owner can view generation logs.</p>
        </div>
      </PageContainer>
    );
  }

  return (
    <PageContainer>
      <TaskStatusPanel
        initialTask={{
          ...task,
          logs: parseLogs(task.logs),
          request: parsePrompt(task.prompt),
          report: buildReport(parseLogs(task.logs)),
        }}
      />
    </PageContainer>
  );
}

function buildReport(logs: string[]) {
  return {
    safetyCheck: findLast(logs, "Safety check"),
    sandboxTest: findLast(logs, "Sandbox test"),
    llm: findLast(logs, "Generated files with OpenAI-compatible LLM") ?? findLast(logs, "template fallback"),
  };
}

function findLast(logs: string[], text: string) {
  return [...logs].reverse().find((log) => log.toLowerCase().includes(text.toLowerCase())) ?? null;
}

function parseLogs(value: string) {
  try {
    const parsed = JSON.parse(value) as unknown;
    return Array.isArray(parsed) ? parsed.map(String) : [];
  } catch {
    return [];
  }
}

function parsePrompt(value: string) {
  try {
    return JSON.parse(value) as {
      title?: string;
      prompt?: string;
      genre?: string;
      style?: string;
    };
  } catch {
    return { prompt: value };
  }
}
