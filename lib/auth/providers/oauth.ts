export type OAuthProviderConfig = {
  provider: string;
  clientId: string;
  clientSecret: string;
  authorizationUrl: string;
  tokenUrl: string;
  userInfoUrl: string;
  emailUrl?: string;
  scope: string;
};

export function getConfiguredOAuthProviders(): OAuthProviderConfig[] {
  const github = getGitHubOAuthProvider();
  return github ? [github] : [];
}

export function getGitHubOAuthProvider(): OAuthProviderConfig | null {
  const clientId = process.env.GITHUB_CLIENT_ID;
  const clientSecret = process.env.GITHUB_CLIENT_SECRET;

  if (!clientId || !clientSecret) {
    return null;
  }

  return {
    provider: "github",
    clientId,
    clientSecret,
    authorizationUrl: "https://github.com/login/oauth/authorize",
    tokenUrl: "https://github.com/login/oauth/access_token",
    userInfoUrl: "https://api.github.com/user",
    emailUrl: "https://api.github.com/user/emails",
    scope: "read:user user:email",
  };
}
