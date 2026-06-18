export type OAuthProviderConfig = {
  provider: string;
  clientId: string;
  clientSecret: string;
  authorizationUrl: string;
  tokenUrl: string;
  userInfoUrl: string;
};

export function getConfiguredOAuthProviders(): OAuthProviderConfig[] {
  return [];
}
