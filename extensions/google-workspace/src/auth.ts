import { GoogleAuth, OAuth2Client } from "google-auth-library";
import type { ResolvedGoogleWorkspaceAccount } from "./types.config.js";

// Required scopes for Calendar and Gmail
export const GOOGLE_WORKSPACE_SCOPES = [
  "https://www.googleapis.com/auth/calendar",
  "https://www.googleapis.com/auth/calendar.events",
  "https://www.googleapis.com/auth/gmail.send",
  "https://www.googleapis.com/auth/gmail.readonly",
  "https://www.googleapis.com/auth/gmail.compose",
];

// Cache for auth instances
const authCache = new Map<string, { key: string; client: OAuth2Client | GoogleAuth }>();
const tokenCache = new Map<string, { token: string; expiresAt: number }>();

function buildAuthKey(account: ResolvedGoogleWorkspaceAccount): string {
  if (account.serviceAccountFile) {
    return `service:${account.serviceAccountFile}`;
  }
  if (account.credentialsFile) {
    return `file:${account.credentialsFile}`;
  }
  if (account.refreshToken && account.clientId && account.clientSecret) {
    return `oauth:${account.email}`;
  }
  return `none:${account.accountId}`;
}

export async function getAccessToken(
  account: ResolvedGoogleWorkspaceAccount,
): Promise<string> {
  const cacheKey = account.accountId;
  const cached = tokenCache.get(cacheKey);

  // Return cached token if still valid (with 5 min buffer)
  if (cached && cached.expiresAt > Date.now() + 5 * 60 * 1000) {
    return cached.token;
  }

  const authKey = buildAuthKey(account);
  let cachedAuth = authCache.get(cacheKey);

  // Service account authentication
  if (account.serviceAccountFile) {
    if (!cachedAuth || cachedAuth.key !== authKey) {
      const auth = new GoogleAuth({
        keyFile: account.serviceAccountFile,
        scopes: GOOGLE_WORKSPACE_SCOPES,
      });
      authCache.set(cacheKey, { key: authKey, client: auth });
      cachedAuth = { key: authKey, client: auth };
    }
    const client = await (cachedAuth.client as GoogleAuth).getClient();
    const tokenResponse = await client.getAccessToken();
    const token = typeof tokenResponse === "string" ? tokenResponse : tokenResponse?.token;
    if (!token) {
      throw new Error("Failed to get access token from service account");
    }
    tokenCache.set(cacheKey, { token, expiresAt: Date.now() + 55 * 60 * 1000 });
    return token;
  }

  // OAuth2 with refresh token
  if (account.refreshToken && account.clientId && account.clientSecret) {
    if (!cachedAuth || cachedAuth.key !== authKey) {
      const oauth2Client = new OAuth2Client(
        account.clientId,
        account.clientSecret,
      );
      oauth2Client.setCredentials({
        refresh_token: account.refreshToken,
      });
      authCache.set(cacheKey, { key: authKey, client: oauth2Client });
      cachedAuth = { key: authKey, client: oauth2Client };
    }

    const oauth2 = cachedAuth.client as OAuth2Client;
    const { credentials } = await oauth2.refreshAccessToken();
    const token = credentials.access_token;
    if (!token) {
      throw new Error("Failed to refresh access token");
    }
    const expiresAt = credentials.expiry_date ?? Date.now() + 55 * 60 * 1000;
    tokenCache.set(cacheKey, { token, expiresAt });
    return token;
  }

  // Direct access token (if provided)
  if (account.accessToken) {
    return account.accessToken;
  }

  // Try application default credentials
  if (!cachedAuth || cachedAuth.key !== authKey) {
    const auth = new GoogleAuth({ scopes: GOOGLE_WORKSPACE_SCOPES });
    authCache.set(cacheKey, { key: authKey, client: auth });
    cachedAuth = { key: authKey, client: auth };
  }
  const client = await (cachedAuth.client as GoogleAuth).getClient();
  const tokenResponse = await client.getAccessToken();
  const token = typeof tokenResponse === "string" ? tokenResponse : tokenResponse?.token;
  if (!token) {
    throw new Error("Failed to get access token via application default credentials");
  }
  tokenCache.set(cacheKey, { token, expiresAt: Date.now() + 55 * 60 * 1000 });
  return token;
}

export function clearTokenCache(accountId?: string): void {
  if (accountId) {
    tokenCache.delete(accountId);
    authCache.delete(accountId);
  } else {
    tokenCache.clear();
    authCache.clear();
  }
}
