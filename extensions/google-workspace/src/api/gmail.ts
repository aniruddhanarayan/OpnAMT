import type { ResolvedGoogleWorkspaceAccount } from "../types.config.js";
import type { GmailMessage, GmailMessageList, GmailThread, GmailSendResult } from "../types.js";
import { getAccessToken } from "../auth.js";

const GMAIL_API_BASE = "https://gmail.googleapis.com/gmail/v1";

async function gmailFetch<T>(
  account: ResolvedGoogleWorkspaceAccount,
  endpoint: string,
  options: RequestInit = {},
): Promise<T> {
  const token = await getAccessToken(account);
  const url = `${GMAIL_API_BASE}${endpoint}`;

  const response = await fetch(url, {
    ...options,
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      ...options.headers,
    },
  });

  if (!response.ok) {
    const error = await response.text();
    throw new Error(`Gmail API error (${response.status}): ${error}`);
  }

  return response.json() as Promise<T>;
}

// Helper to encode email as base64url
function encodeBase64Url(str: string): string {
  const base64 = Buffer.from(str, "utf-8").toString("base64");
  return base64.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

// Helper to decode base64url
function decodeBase64Url(str: string): string {
  const base64 = str.replace(/-/g, "+").replace(/_/g, "/");
  return Buffer.from(base64, "base64").toString("utf-8");
}

// Build MIME message
function buildMimeMessage(params: {
  to: string[];
  cc?: string[];
  bcc?: string[];
  subject: string;
  body: string;
  bodyHtml?: string;
  inReplyTo?: string;
  references?: string;
  from?: string;
}): string {
  const boundary = `boundary_${Date.now()}_${Math.random().toString(36).slice(2)}`;
  const lines: string[] = [];

  // Headers
  if (params.from) lines.push(`From: ${params.from}`);
  lines.push(`To: ${params.to.join(", ")}`);
  if (params.cc?.length) lines.push(`Cc: ${params.cc.join(", ")}`);
  if (params.bcc?.length) lines.push(`Bcc: ${params.bcc.join(", ")}`);
  lines.push(`Subject: ${params.subject}`);
  if (params.inReplyTo) lines.push(`In-Reply-To: ${params.inReplyTo}`);
  if (params.references) lines.push(`References: ${params.references}`);
  lines.push("MIME-Version: 1.0");

  if (params.bodyHtml) {
    // Multipart for HTML + plain text
    lines.push(`Content-Type: multipart/alternative; boundary="${boundary}"`);
    lines.push("");
    lines.push(`--${boundary}`);
    lines.push("Content-Type: text/plain; charset=UTF-8");
    lines.push("");
    lines.push(params.body);
    lines.push(`--${boundary}`);
    lines.push("Content-Type: text/html; charset=UTF-8");
    lines.push("");
    lines.push(params.bodyHtml);
    lines.push(`--${boundary}--`);
  } else {
    // Plain text only
    lines.push("Content-Type: text/plain; charset=UTF-8");
    lines.push("");
    lines.push(params.body);
  }

  return lines.join("\r\n");
}

export type SendEmailParams = {
  to: string[];
  cc?: string[];
  bcc?: string[];
  subject: string;
  body: string;
  bodyHtml?: string;
  threadId?: string;
  inReplyTo?: string;
  references?: string;
};

export async function sendEmail(
  account: ResolvedGoogleWorkspaceAccount,
  params: SendEmailParams,
): Promise<GmailSendResult> {
  const mimeMessage = buildMimeMessage({
    ...params,
    from: account.email,
  });
  const raw = encodeBase64Url(mimeMessage);

  const body: Record<string, unknown> = { raw };
  if (params.threadId) body.threadId = params.threadId;

  return gmailFetch<GmailSendResult>(account, "/users/me/messages/send", {
    method: "POST",
    body: JSON.stringify(body),
  });
}

export type CreateDraftParams = SendEmailParams;

export async function createDraft(
  account: ResolvedGoogleWorkspaceAccount,
  params: CreateDraftParams,
): Promise<{ id: string; message: GmailMessage }> {
  const mimeMessage = buildMimeMessage({
    ...params,
    from: account.email,
  });
  const raw = encodeBase64Url(mimeMessage);

  const body: Record<string, unknown> = {
    message: { raw, threadId: params.threadId },
  };

  return gmailFetch<{ id: string; message: GmailMessage }>(account, "/users/me/drafts", {
    method: "POST",
    body: JSON.stringify(body),
  });
}

export type ListMessagesParams = {
  query?: string;
  maxResults?: number;
  labelIds?: string[];
  pageToken?: string;
};

export async function listMessages(
  account: ResolvedGoogleWorkspaceAccount,
  params: ListMessagesParams = {},
): Promise<GmailMessageList> {
  const searchParams = new URLSearchParams();
  if (params.query) searchParams.set("q", params.query);
  if (params.maxResults) searchParams.set("maxResults", String(params.maxResults));
  if (params.labelIds?.length) {
    params.labelIds.forEach((id) => searchParams.append("labelIds", id));
  }
  if (params.pageToken) searchParams.set("pageToken", params.pageToken);

  const query = searchParams.toString();
  const endpoint = `/users/me/messages${query ? `?${query}` : ""}`;

  return gmailFetch<GmailMessageList>(account, endpoint);
}

export async function getMessage(
  account: ResolvedGoogleWorkspaceAccount,
  messageId: string,
  format: "full" | "metadata" | "minimal" | "raw" = "full",
): Promise<GmailMessage> {
  const id = encodeURIComponent(messageId);
  return gmailFetch<GmailMessage>(account, `/users/me/messages/${id}?format=${format}`);
}

export async function getThread(
  account: ResolvedGoogleWorkspaceAccount,
  threadId: string,
  format: "full" | "metadata" | "minimal" = "full",
): Promise<GmailThread> {
  const id = encodeURIComponent(threadId);
  return gmailFetch<GmailThread>(account, `/users/me/threads/${id}?format=${format}`);
}

export type SearchMessagesParams = {
  query: string;
  maxResults?: number;
};

export async function searchMessages(
  account: ResolvedGoogleWorkspaceAccount,
  params: SearchMessagesParams,
): Promise<GmailMessage[]> {
  const list = await listMessages(account, {
    query: params.query,
    maxResults: params.maxResults ?? 10,
  });

  if (!list.messages?.length) {
    return [];
  }

  // Fetch full message details
  const messages = await Promise.all(
    list.messages.map((m) => getMessage(account, m.id)),
  );

  return messages;
}

// Helper to extract email body from message
export function extractMessageBody(message: GmailMessage): { text?: string; html?: string } {
  const result: { text?: string; html?: string } = {};

  function extractFromParts(parts: GmailMessage["payload"][]): void {
    for (const part of parts) {
      if (!part) continue;

      if (part.mimeType === "text/plain" && part.body?.data) {
        result.text = decodeBase64Url(part.body.data);
      } else if (part.mimeType === "text/html" && part.body?.data) {
        result.html = decodeBase64Url(part.body.data);
      } else if (part.parts) {
        extractFromParts(part.parts as GmailMessage["payload"][]);
      }
    }
  }

  if (message.payload) {
    if (message.payload.body?.data) {
      const decoded = decodeBase64Url(message.payload.body.data);
      if (message.payload.mimeType === "text/html") {
        result.html = decoded;
      } else {
        result.text = decoded;
      }
    }
    if (message.payload.parts) {
      extractFromParts(message.payload.parts as GmailMessage["payload"][]);
    }
  }

  return result;
}

// Helper to extract headers from message
export function getMessageHeader(message: GmailMessage, name: string): string | undefined {
  return message.payload?.headers?.find(
    (h) => h.name.toLowerCase() === name.toLowerCase(),
  )?.value;
}
