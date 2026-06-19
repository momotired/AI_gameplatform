import { NextResponse } from "next/server";
import { getAppUrl } from "@/lib/auth/github-oauth";

export async function GET() {
  return NextResponse.redirect(new URL("/login?error=google_not_implemented", getAppUrl()));
}
