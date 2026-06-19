import { cookies } from "next/headers";
import { randomBytes } from "node:crypto";
import { hashPassword } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { getGitHubOAuthProvider } from "@/lib/auth/providers";

const GITHUB_STATE_COOKIE = "gameforge_github_oauth_state";
const STATE_MAX_AGE = 60 * 10;

type GitHubTokenResponse = {
  access_token?: string;
  token_type?: string;
  scope?: string;
  error?: string;
  error_description?: string;
};

type GitHubUserResponse = {
  id: number;
  login: string;
  name?: string | null;
  email?: string | null;
};

type GitHubEmailResponse = {
  email: string;
  primary: boolean;
  verified: boolean;
  visibility: string | null;
};

export function getAppUrl() {
  return process.env.APP_URL?.replace(/\/$/, "") ?? "http://localhost:7300";
}

export function getGitHubCallbackUrl() {
  return (
    process.env.GITHUB_CALLBACK_URL ??
    `${getAppUrl()}/api/auth/github/callback`
  );
}

export async function createGitHubAuthorizationUrl() {
  const provider = getGitHubOAuthProvider();
  if (!provider) {
    throw new Error("GitHub OAuth is not configured.");
  }

  const state = randomBytes(24).toString("base64url");
  const cookieStore = await cookies();
  cookieStore.set(GITHUB_STATE_COOKIE, state, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: STATE_MAX_AGE,
  });

  const url = new URL(provider.authorizationUrl);
  url.searchParams.set("client_id", provider.clientId);
  url.searchParams.set("redirect_uri", getGitHubCallbackUrl());
  url.searchParams.set("scope", provider.scope);
  url.searchParams.set("state", state);

  return url;
}

export async function validateGitHubState(state: string | null) {
  const cookieStore = await cookies();
  const expected = cookieStore.get(GITHUB_STATE_COOKIE)?.value;
  cookieStore.set(GITHUB_STATE_COOKIE, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 0,
  });

  return Boolean(state && expected && state === expected);
}

export async function exchangeGitHubCode(code: string) {
  const provider = getGitHubOAuthProvider();
  if (!provider) {
    throw new Error("GitHub OAuth is not configured.");
  }

  const response = await fetch(provider.tokenUrl, {
    method: "POST",
    headers: {
      Accept: "application/json",
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      client_id: provider.clientId,
      client_secret: provider.clientSecret,
      code,
      redirect_uri: getGitHubCallbackUrl(),
    }),
  });

  const data = (await response.json()) as GitHubTokenResponse;

  if (!response.ok || !data.access_token) {
    throw new Error(data.error_description ?? data.error ?? "Failed to exchange GitHub code.");
  }

  return data.access_token;
}

export async function fetchGitHubProfile(accessToken: string) {
  const provider = getGitHubOAuthProvider();
  if (!provider) {
    throw new Error("GitHub OAuth is not configured.");
  }

  const userResponse = await fetch(provider.userInfoUrl, {
    headers: {
      Accept: "application/vnd.github+json",
      Authorization: `Bearer ${accessToken}`,
      "X-GitHub-Api-Version": "2022-11-28",
    },
  });

  if (!userResponse.ok) {
    throw new Error("Failed to fetch GitHub user.");
  }

  const githubUser = (await userResponse.json()) as GitHubUserResponse;
  const email = githubUser.email ?? (await fetchPrimaryGitHubEmail(accessToken));

  if (!email) {
    throw new Error("GitHub account does not expose a verified primary email.");
  }

  return {
    providerAccountId: String(githubUser.id),
    email: email.toLowerCase(),
    nickname: githubUser.name?.trim() || githubUser.login,
  };
}

async function fetchPrimaryGitHubEmail(accessToken: string) {
  const provider = getGitHubOAuthProvider();
  if (!provider?.emailUrl) {
    return null;
  }

  const response = await fetch(provider.emailUrl, {
    headers: {
      Accept: "application/vnd.github+json",
      Authorization: `Bearer ${accessToken}`,
      "X-GitHub-Api-Version": "2022-11-28",
    },
  });

  if (!response.ok) {
    return null;
  }

  const emails = (await response.json()) as GitHubEmailResponse[];
  return emails.find((item) => item.primary && item.verified)?.email ?? null;
}

export async function findOrCreateGitHubUser(profile: {
  providerAccountId: string;
  email: string;
  nickname: string;
}) {
  const existingAccount = await prisma.oAuthAccount.findUnique({
    where: {
      provider_providerAccountId: {
        provider: "github",
        providerAccountId: profile.providerAccountId,
      },
    },
    select: {
      user: {
        select: {
          id: true,
        },
      },
    },
  });

  if (existingAccount) {
    return existingAccount.user;
  }

  const existingUser = await prisma.user.findUnique({
    where: { email: profile.email },
    select: { id: true },
  });

  if (existingUser) {
    await prisma.oAuthAccount.create({
      data: {
        userId: existingUser.id,
        provider: "github",
        providerAccountId: profile.providerAccountId,
      },
    });
    return existingUser;
  }

  return prisma.user.create({
    data: {
      email: profile.email,
      nickname: profile.nickname,
      passwordHash: await hashPassword(randomBytes(32).toString("base64url")),
      role: "USER",
      oauthAccounts: {
        create: {
          provider: "github",
          providerAccountId: profile.providerAccountId,
        },
      },
    },
    select: {
      id: true,
    },
  });
}
