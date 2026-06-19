import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { getLocale } from "@/lib/i18n";

export async function GET() {
  const [user, locale] = await Promise.all([getCurrentUser(), getLocale()]);
  return NextResponse.json({ user, locale });
}
