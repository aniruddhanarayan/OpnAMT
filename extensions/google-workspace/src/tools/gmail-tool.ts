import { Type, type Static } from "@sinclair/typebox";
import type { OpnamtPluginApi } from "../../../../src/plugins/types.js";
import type { GoogleWorkspacePluginConfig } from "../types.config.js";
import { resolveAccount } from "../accounts.js";
import * as gmailApi from "../api/gmail.js";

const GmailToolSchema = Type.Object({
  action: Type.Union([
    Type.Literal("send"),
    Type.Literal("reply"),
    Type.Literal("draft"),
    Type.Literal("search"),
    Type.Literal("list_messages"),
    Type.Literal("get_message"),
    Type.Literal("get_thread"),
  ], { description: "The Gmail action to perform" }),

  // Send/Reply/Draft parameters
  to: Type.Optional(Type.Array(Type.String(), { description: "Recipient email addresses" })),
  cc: Type.Optional(Type.Array(Type.String(), { description: "CC recipients" })),
  bcc: Type.Optional(Type.Array(Type.String(), { description: "BCC recipients" })),
  subject: Type.Optional(Type.String({ description: "Email subject line" })),
  body: Type.Optional(Type.String({ description: "Plain text email body" })),
  bodyHtml: Type.Optional(Type.String({ description: "HTML email body (optional)" })),

  // Reply parameters
  threadId: Type.Optional(Type.String({ description: "Thread ID for replies" })),
  messageId: Type.Optional(Type.String({ description: "Message ID for replies or get_message" })),

  // Search/List parameters
  query: Type.Optional(Type.String({ description: "Gmail search query (e.g., 'from:alice subject:meeting')" })),
  maxResults: Type.Optional(Type.Number({ description: "Maximum number of results" })),
  labelIds: Type.Optional(Type.Array(Type.String(), { description: "Filter by label IDs" })),

  // Account selection
  accountId: Type.Optional(Type.String({ description: "Google account ID to use" })),
});

type GmailToolParams = Static<typeof GmailToolSchema>;

export function createGmailTool(api: OpnamtPluginApi) {
  const pluginConfig = (api.pluginConfig ?? {}) as GoogleWorkspacePluginConfig;
  const gmailConfig = pluginConfig.gmail ?? {};

  function validateRecipients(emails: string[]): void {
    const allowedDomains = gmailConfig.allowedRecipientDomains;
    if (!allowedDomains || allowedDomains.length === 0) return;
    if (allowedDomains.includes("*")) return;

    for (const email of emails) {
      const domain = email.split("@")[1]?.toLowerCase();
      if (!domain || !allowedDomains.some((d) => d.toLowerCase() === domain)) {
        throw new Error(
          `Recipient domain not allowed: ${domain}. Allowed domains: ${allowedDomains.join(", ")}`,
        );
      }
    }
  }

  return {
    name: "google_gmail",
    description: `Send and manage emails via Gmail API.

Actions:
- send: Send a new email
- reply: Reply to an existing thread
- draft: Create an email draft
- search: Search emails with Gmail query syntax
- list_messages: List recent messages
- get_message: Get details of a specific message
- get_thread: Get all messages in a thread

Example: Send an email:
{ "action": "send", "to": ["alice@example.com"], "subject": "Meeting Tomorrow", "body": "Hi Alice, looking forward to our meeting!" }

Gmail search operators: from:, to:, subject:, has:attachment, is:unread, newer_than:, older_than:, etc.`,
    parameters: GmailToolSchema,

    async execute(_id: string, params: Record<string, unknown>) {
      const args = params as GmailToolParams;
      const account = resolveAccount(pluginConfig, args.accountId);

      if (!account) {
        throw new Error(
          "No Google Workspace account configured. Please configure an account in plugins.entries.google-workspace.config.accounts",
        );
      }

      switch (args.action) {
        case "send": {
          if (!args.to?.length) throw new Error("to is required for send");
          if (!args.subject) throw new Error("subject is required for send");
          if (!args.body) throw new Error("body is required for send");

          validateRecipients([...args.to, ...(args.cc ?? []), ...(args.bcc ?? [])]);

          const result = await gmailApi.sendEmail(account, {
            to: args.to,
            cc: args.cc,
            bcc: args.bcc,
            subject: args.subject,
            body: args.body,
            bodyHtml: args.bodyHtml,
          });

          return {
            content: [
              {
                type: "text",
                text: JSON.stringify(
                  {
                    success: true,
                    messageId: result.id,
                    threadId: result.threadId,
                    to: args.to,
                    subject: args.subject,
                  },
                  null,
                  2,
                ),
              },
            ],
            details: { result },
          };
        }

        case "reply": {
          if (!args.threadId) throw new Error("threadId is required for reply");
          if (!args.body) throw new Error("body is required for reply");

          // Get the thread to find the original message for In-Reply-To header
          const thread = await gmailApi.getThread(account, args.threadId);
          const lastMessage = thread.messages?.at(-1);
          const messageIdHeader = lastMessage
            ? gmailApi.getMessageHeader(lastMessage, "Message-ID")
            : undefined;
          const subjectHeader = lastMessage
            ? gmailApi.getMessageHeader(lastMessage, "Subject")
            : args.subject;

          // Get recipients from original message
          const fromHeader = lastMessage
            ? gmailApi.getMessageHeader(lastMessage, "From")
            : undefined;
          const toAddresses = args.to?.length
            ? args.to
            : fromHeader
              ? [fromHeader.replace(/.*<(.+)>.*/, "$1")]
              : [];

          if (!toAddresses.length) {
            throw new Error("Could not determine reply recipients");
          }

          validateRecipients(toAddresses);

          const result = await gmailApi.sendEmail(account, {
            to: toAddresses,
            cc: args.cc,
            subject: subjectHeader?.startsWith("Re:") ? subjectHeader : `Re: ${subjectHeader ?? ""}`,
            body: args.body,
            bodyHtml: args.bodyHtml,
            threadId: args.threadId,
            inReplyTo: messageIdHeader,
            references: messageIdHeader,
          });

          return {
            content: [
              {
                type: "text",
                text: JSON.stringify(
                  {
                    success: true,
                    messageId: result.id,
                    threadId: result.threadId,
                    repliedTo: args.threadId,
                  },
                  null,
                  2,
                ),
              },
            ],
            details: { result },
          };
        }

        case "draft": {
          if (!args.to?.length) throw new Error("to is required for draft");
          if (!args.subject) throw new Error("subject is required for draft");
          if (!args.body) throw new Error("body is required for draft");

          validateRecipients([...args.to, ...(args.cc ?? []), ...(args.bcc ?? [])]);

          const result = await gmailApi.createDraft(account, {
            to: args.to,
            cc: args.cc,
            bcc: args.bcc,
            subject: args.subject,
            body: args.body,
            bodyHtml: args.bodyHtml,
          });

          return {
            content: [
              {
                type: "text",
                text: JSON.stringify(
                  {
                    success: true,
                    draftId: result.id,
                    messageId: result.message?.id,
                    to: args.to,
                    subject: args.subject,
                  },
                  null,
                  2,
                ),
              },
            ],
            details: { result },
          };
        }

        case "search": {
          if (!args.query) throw new Error("query is required for search");

          const messages = await gmailApi.searchMessages(account, {
            query: args.query,
            maxResults: args.maxResults ?? 10,
          });

          const results = messages.map((m) => ({
            id: m.id,
            threadId: m.threadId,
            snippet: m.snippet,
            from: gmailApi.getMessageHeader(m, "From"),
            to: gmailApi.getMessageHeader(m, "To"),
            subject: gmailApi.getMessageHeader(m, "Subject"),
            date: gmailApi.getMessageHeader(m, "Date"),
          }));

          return {
            content: [
              {
                type: "text",
                text: JSON.stringify({ query: args.query, count: results.length, results }, null, 2),
              },
            ],
            details: { messages },
          };
        }

        case "list_messages": {
          const list = await gmailApi.listMessages(account, {
            query: args.query,
            maxResults: args.maxResults ?? 10,
            labelIds: args.labelIds,
          });

          if (!list.messages?.length) {
            return {
              content: [{ type: "text", text: JSON.stringify({ messages: [] }, null, 2) }],
              details: { messages: [] },
            };
          }

          // Fetch message details
          const messages = await Promise.all(
            list.messages.slice(0, args.maxResults ?? 10).map(async (m) => {
              const msg = await gmailApi.getMessage(account, m.id, "metadata");
              return {
                id: msg.id,
                threadId: msg.threadId,
                snippet: msg.snippet,
                from: gmailApi.getMessageHeader(msg, "From"),
                subject: gmailApi.getMessageHeader(msg, "Subject"),
                date: gmailApi.getMessageHeader(msg, "Date"),
              };
            }),
          );

          return {
            content: [{ type: "text", text: JSON.stringify({ messages }, null, 2) }],
            details: { messages },
          };
        }

        case "get_message": {
          if (!args.messageId) throw new Error("messageId is required for get_message");

          const message = await gmailApi.getMessage(account, args.messageId);
          const body = gmailApi.extractMessageBody(message);

          return {
            content: [
              {
                type: "text",
                text: JSON.stringify(
                  {
                    id: message.id,
                    threadId: message.threadId,
                    from: gmailApi.getMessageHeader(message, "From"),
                    to: gmailApi.getMessageHeader(message, "To"),
                    cc: gmailApi.getMessageHeader(message, "Cc"),
                    subject: gmailApi.getMessageHeader(message, "Subject"),
                    date: gmailApi.getMessageHeader(message, "Date"),
                    body: body.text ?? body.html,
                    snippet: message.snippet,
                  },
                  null,
                  2,
                ),
              },
            ],
            details: { message, body },
          };
        }

        case "get_thread": {
          if (!args.threadId) throw new Error("threadId is required for get_thread");

          const thread = await gmailApi.getThread(account, args.threadId);

          const messages = (thread.messages ?? []).map((m) => ({
            id: m.id,
            from: gmailApi.getMessageHeader(m, "From"),
            to: gmailApi.getMessageHeader(m, "To"),
            subject: gmailApi.getMessageHeader(m, "Subject"),
            date: gmailApi.getMessageHeader(m, "Date"),
            snippet: m.snippet,
            body: gmailApi.extractMessageBody(m).text,
          }));

          return {
            content: [
              {
                type: "text",
                text: JSON.stringify(
                  {
                    threadId: thread.id,
                    messageCount: messages.length,
                    messages,
                  },
                  null,
                  2,
                ),
              },
            ],
            details: { thread },
          };
        }

        default:
          throw new Error(`Unknown action: ${args.action}`);
      }
    },
  };
}
