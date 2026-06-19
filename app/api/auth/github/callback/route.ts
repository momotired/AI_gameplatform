import { NextResponse } from "next/server";
import { createSession } from "@/lib/auth";
import {
  exchangeGitHubCode,
  fetchGitHubProfile,
  findOrCreateGitHubUser,
  getAppUrl,
  validateGitHubState,
} from "@/lib/auth/github-oauth";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const appUrl = getAppUrl();
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  const error = url.searchParams.get("error");

  if (error) {
    return NextResponse.redirect(new URL(`/login?error=${encodeURIComponent(error)}`, appUrl));
  }

  if (!code || !(await validateGitHubState(state))) {
    return NextResponse.redirect(new URL("/login?error=invalid_oauth_state", appUrl));
  }

  try {
    const accessToken = await exchangeGitHubCode(code);
    const profile = await fetchGitHubProfile(accessToken);
    const user = await findOrCreateGitHubUser(profile);
    await createSession(user.id);

    return NextResponse.redirect(new URL("/", appUrl));
  } catch (oauthError) {
    const message = oauthError instanceof Error ? oauthError.message : "github_oauth_failed";
    return NextResponse.redirect(
      new URL(`/login?error=${encodeURIComponent(message)}`, appUrl),
    );
  }
}
