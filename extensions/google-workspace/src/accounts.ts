import type {
  GoogleWorkspacePluginConfig,
  GoogleWorkspaceAccountConfig,
  ResolvedGoogleWorkspaceAccount,
} from "./types.config.js";

export function resolveAccount(
  config: GoogleWorkspacePluginConfig | undefined,
  accountId?: string,
): ResolvedGoogleWorkspaceAccount | null {
  if (!config?.accounts) {
    return null;
  }

  // Use provided accountId or default
  const targetId = accountId ?? config.defaultAccount ?? "default";
  const accountConfig = config.accounts[targetId];

  if (!accountConfig || accountConfig.enabled === false) {
    // Try to find any enabled account
    for (const [id, acc] of Object.entries(config.accounts)) {
      if (acc.enabled !== false) {
        return resolveAccountConfig(id, acc);
      }
    }
    return null;
  }

  return resolveAccountConfig(targetId, accountConfig);
}

function resolveAccountConfig(
  accountId: string,
  config: GoogleWorkspaceAccountConfig,
): ResolvedGoogleWorkspaceAccount {
  return {
    accountId,
    email: config.email ?? accountId,
    refreshToken: config.refreshToken ?? process.env.GOOGLE_WORKSPACE_REFRESH_TOKEN,
    clientId: config.clientId ?? process.env.GOOGLE_WORKSPACE_CLIENT_ID,
    clientSecret: config.clientSecret ?? process.env.GOOGLE_WORKSPACE_CLIENT_SECRET,
    credentialsFile: config.credentialsFile ?? process.env.GOOGLE_WORKSPACE_CREDENTIALS_FILE,
    serviceAccountFile: config.serviceAccountFile ?? process.env.GOOGLE_WORKSPACE_SERVICE_ACCOUNT_FILE,
  };
}

export function listAccounts(
  config: GoogleWorkspacePluginConfig | undefined,
): ResolvedGoogleWorkspaceAccount[] {
  if (!config?.accounts) {
    return [];
  }

  const accounts: ResolvedGoogleWorkspaceAccount[] = [];
  for (const [id, acc] of Object.entries(config.accounts)) {
    if (acc.enabled !== false) {
      accounts.push(resolveAccountConfig(id, acc));
    }
  }
  return accounts;
}

export function getDefaultAccountId(
  config: GoogleWorkspacePluginConfig | undefined,
): string | null {
  if (!config) {
    return null;
  }
  if (config.defaultAccount && config.accounts?.[config.defaultAccount]) {
    return config.defaultAccount;
  }
  // Return first available account
  if (config.accounts) {
    for (const [id, acc] of Object.entries(config.accounts)) {
      if (acc.enabled !== false) {
        return id;
      }
    }
  }
  return null;
}
