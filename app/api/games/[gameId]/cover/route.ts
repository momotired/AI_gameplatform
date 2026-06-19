import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { coverService } from "@/services/cover-service";

type RouteContext = {
  params: Promise<{ gameId: string }>;
};

export async function POST(request: Request, context: RouteContext) {
  const { gameId } = await context.params;
  const user = await getCurrentUser();

  try {
    const formData = await request.formData();
    const file = formData.get("cover");

    if (!(file instanceof File) || file.size === 0) {
      return NextResponse.json({ error: "Cover image is required." }, { status: 400 });
    }

    const result = await coverService.updateGameCover(gameId, user, file);
    if ("error" in result) {
      return NextResponse.json({ error: result.error }, { status: result.status });
    }

    return NextResponse.json({ game: result.game });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to upload cover.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
