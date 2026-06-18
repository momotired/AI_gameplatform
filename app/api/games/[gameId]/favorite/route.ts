import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";

type RouteContext = {
  params: Promise<{ gameId: string }>;
};

export async function POST(_request: Request, context: RouteContext) {
  await context.params;
  const user = await getCurrentUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }

  return NextResponse.json(
    { error: "Game favorites are reserved for a future milestone." },
    { status: 501 },
  );
}

export async function DELETE(_request: Request, context: RouteContext) {
  await context.params;
  const user = await getCurrentUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }

  return NextResponse.json(
    { error: "Game favorites are reserved for a future milestone." },
    { status: 501 },
  );
}
