import { NextResponse } from "next/server";
import { createSession, hashPassword } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { getStringField, isValidEmail, normalizeEmail } from "@/lib/validations";

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      nickname?: unknown;
      email?: unknown;
      password?: unknown;
    };

    const nickname = getStringField(body.nickname);
    const email = normalizeEmail(getStringField(body.email));
    const password = getStringField(body.password);

    if (!nickname) {
      return NextResponse.json({ error: "Nickname is required." }, { status: 400 });
    }

    if (!isValidEmail(email)) {
      return NextResponse.json({ error: "Please enter a valid email address." }, { status: 400 });
    }

    if (password.length < 6) {
      return NextResponse.json({ error: "Password must be at least 6 characters." }, { status: 400 });
    }

    const existingUser = await prisma.user.findUnique({
      where: { email },
      select: { id: true },
    });

    if (existingUser) {
      return NextResponse.json({ error: "Email is already registered." }, { status: 409 });
    }

    const user = await prisma.user.create({
      data: {
        nickname,
        email,
        passwordHash: await hashPassword(password),
      },
      select: {
        id: true,
        email: true,
        nickname: true,
        role: true,
      },
    });

    await createSession(user.id);

    return NextResponse.json({ user });
  } catch {
    return NextResponse.json({ error: "Failed to register." }, { status: 500 });
  }
}
