import { NextResponse } from "next/server";
import { createGitHubAuthorizationUrl } from "@/lib/auth/github-oauth";

export async function GET() {
  try {
    return NextResponse.redirect(await createGitHubAuthorizationUrl());
  } catch {
    return NextResponse.redirect(new URL("/login?error=github_not_configured", getFallbackAppUrl()));
  }
}

function getFallbackAppUrl() {
  return process.env.APP_URL?.replace(/\/$/, "") ?? "http://localhost:7300";
}
