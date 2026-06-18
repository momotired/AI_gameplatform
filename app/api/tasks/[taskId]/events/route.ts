import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/db";

type RouteContext = {
  params: Promise<{ taskId: string }>;
};

export async function GET(_request: Request, context: RouteContext) {
  const { taskId } = await context.params;
  const user = await getCurrentUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }

  const task = await prisma.generationTask.findUnique({
    where: { id: taskId },
    select: { userId: true },
  });

  if (!task) {
    return NextResponse.json({ error: "Task not found." }, { status: 404 });
  }

  if (task.userId !== user.id && user.role !== "ADMIN") {
    return NextResponse.json({ error: "Forbidden." }, { status: 403 });
  }

  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      let closed = false;
      for (let i = 0; i < 120 && !closed; i += 1) {
        const nextTask = await prisma.generationTask.findUnique({
          where: { id: taskId },
          select: {
            id: true,
            status: true,
            progress: true,
            currentStep: true,
            logs: true,
            errorMessage: true,
            gameId: true,
            versionId: true,
            bundleUrl: true,
            manifestUrl: true,
          },
        });

        if (!nextTask) {
          controller.enqueue(encoder.encode(`event: error\ndata: ${JSON.stringify({ error: "Task not found." })}\n\n`));
          break;
        }

        controller.enqueue(encoder.encode(`data: ${JSON.stringify({ task: nextTask })}\n\n`));

        if (nextTask.status === "success" || nextTask.status === "failed") {
          break;
        }

        await new Promise((resolve) => setTimeout(resolve, 1000));
      }

      closed = true;
      controller.close();
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
    },
  });
}
