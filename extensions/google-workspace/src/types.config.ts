export type GoogleWorkspaceAccountConfig = {
  enabled?: boolean;
  email?: string;
  credentialsFile?: string;
  serviceAccountFile?: string;
  refreshToken?: string;
  clientId?: string;
  clientSecret?: string;
};

export type GoogleWorkspaceCalendarConfig = {
  enabled?: boolean;
  defaultMeetEnabled?: boolean;
  defaultCalendarId?: string;
};

export type GoogleWorkspaceGmailConfig = {
  enabled?: boolean;
  allowedRecipientDomains?: string[];
};

export type GoogleWorkspacePluginConfig = {
  enabled?: boolean;
  defaultAccount?: string;
  accounts?: Record<string, GoogleWorkspaceAccountConfig>;
  calendar?: GoogleWorkspaceCalendarConfig;
  gmail?: GoogleWorkspaceGmailConfig;
};

export type ResolvedGoogleWorkspaceAccount = {
  accountId: string;
  email: string;
  accessToken?: string;
  refreshToken?: string;
  clientId?: string;
  clientSecret?: string;
  credentialsFile?: string;
  serviceAccountFile?: string;
};
