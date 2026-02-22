/**
 * Email Trigger
 *
 * Monitors email inbox and fires triggers for new/important messages.
 * Integrates with Google Workspace plugin for Gmail access.
 */

import type {
  EmailTrigger,
  EmailTriggerConfig,
  EmailTriggerEvent,
  TriggerEventHandler,
} from "./trigger-types.js";

// ============================================================================
// Default Configuration
// ============================================================================

export const DEFAULT_EMAIL_TRIGGER_CONFIG: EmailTriggerConfig = {
  enabled: false, // Disabled by default
  pollIntervalMs: 120000, // 2 minutes
  importantSenders: [],
  keywords: [],
  accounts: undefined,
  labelIds: ["INBOX", "UNREAD"],
};

// ============================================================================
// Email Message Interface (from Google Workspace)
// ============================================================================

export type EmailMessageData = {
  id: string;
  threadId: string;
  snippet?: string;
  payload?: {
    headers?: Array<{ name: string; value: string }>;
  };
  internalDate?: string;
  labelIds?: string[];
};

// ============================================================================
// Email API Interface
// ============================================================================

export type EmailApiProvider = {
  listMessages(params: {
    query?: string;
    maxResults?: number;
    labelIds?: string[];
    accountId?: string;
  }): Promise<{ messages?: Array<{ id: string; threadId: string }> }>;

  getMessage(messageId: string, accountId?: string): Promise<EmailMessageData>;
};

// ============================================================================
// Email Trigger Implementation
// ============================================================================

export class EmailTriggerManager {
  private trigger: EmailTrigger;
  private pollInterval: ReturnType<typeof setInterval> | null = null;
  private eventHandler: TriggerEventHandler | null = null;
  private emailApi: EmailApiProvider | null = null;

  constructor(config: Partial<EmailTriggerConfig> = {}) {
    const fullConfig = { ...DEFAULT_EMAIL_TRIGGER_CONFIG, ...config };

    this.trigger = {
      id: "email-trigger",
      name: "Email Trigger",
      kind: "email",
      enabled: fullConfig.enabled,
      status: fullConfig.enabled ? "active" : "disabled",
      fireCount: 0,
      config: fullConfig,
      processedMessageIds: new Set(),
    };
  }

  // --------------------------------------------------------------------------
  // Lifecycle
  // --------------------------------------------------------------------------

  start(handler: TriggerEventHandler, emailApi?: EmailApiProvider): void {
    if (this.pollInterval) {
      return; // Already running
    }

    this.eventHandler = handler;
    this.emailApi = emailApi ?? null;
    this.trigger.status = this.emailApi ? "active" : "error";

    if (!this.emailApi) {
      this.trigger.lastError = "No email API provider configured";
      return;
    }

    // Poll at configured interval
    this.pollInterval = setInterval(() => {
      this.pollAndCheck().catch((err) => {
        this.trigger.status = "error";
        this.trigger.lastError = String(err);
      });
    }, this.trigger.config.pollIntervalMs);

    // Poll immediately
    this.pollAndCheck().catch((err) => {
      this.trigger.status = "error";
      this.trigger.lastError = String(err);
    });
  }

  stop(): void {
    if (this.pollInterval) {
      clearInterval(this.pollInterval);
      this.pollInterval = null;
    }
    this.trigger.status = "paused";
  }

  // --------------------------------------------------------------------------
  // Email Polling
  // --------------------------------------------------------------------------

  private async pollAndCheck(): Promise<void> {
    if (!this.trigger.enabled || !this.eventHandler || !this.emailApi) {
      return;
    }

    try {
      // Build query for unread messages
      const query = "is:unread";

      const result = await this.emailApi.listMessages({
        query,
        maxResults: 20,
        labelIds: this.trigger.config.labelIds,
        accountId: this.trigger.config.accounts?.[0],
      });

      const messages = result.messages ?? [];

      for (const msgRef of messages) {
        // Skip already processed messages
        if (this.trigger.processedMessageIds.has(msgRef.id)) {
          continue;
        }

        // Fetch full message
        const message = await this.emailApi.getMessage(
          msgRef.id,
          this.trigger.config.accounts?.[0],
        );

        await this.processMessage(message);

        // Mark as processed
        this.trigger.processedMessageIds.add(msgRef.id);
        this.trigger.lastMessageId = msgRef.id;
      }

      // Limit processed IDs set size (keep last 1000)
      this.cleanupProcessedIds();
    } catch (err) {
      console.error("Email trigger error:", err);
      throw err;
    }
  }

  private async processMessage(message: EmailMessageData): Promise<void> {
    const from = this.getHeader(message, "From") ?? "";
    const to = this.getHeader(message, "To") ?? "";
    const subject = this.getHeader(message, "Subject") ?? "";
    const date = this.getHeader(message, "Date");

    // Determine if message is important
    const { isImportant, matchedKeywords } = this.checkImportance(from, subject, message.snippet);

    const event: EmailTriggerEvent = {
      type: isImportant ? "email:important" : "email:received",
      messageId: message.id,
      threadId: message.threadId,
      from: this.extractEmail(from),
      to: this.parseRecipients(to),
      subject,
      snippet: message.snippet ?? "",
      receivedAt: date ? new Date(date) : new Date(),
      isImportant,
      matchedKeywords: matchedKeywords.length > 0 ? matchedKeywords : undefined,
    };

    await this.fireEvent(event);
  }

  private checkImportance(
    from: string,
    subject: string,
    snippet?: string,
  ): { isImportant: boolean; matchedKeywords: string[] } {
    const fromEmail = this.extractEmail(from).toLowerCase();
    const subjectLower = subject.toLowerCase();
    const snippetLower = (snippet ?? "").toLowerCase();

    // Check important senders
    const importantSenders = this.trigger.config.importantSenders ?? [];
    const fromImportant = importantSenders.some((sender) =>
      fromEmail.includes(sender.toLowerCase()),
    );

    // Check keywords
    const keywords = this.trigger.config.keywords ?? [];
    const matchedKeywords = keywords.filter(
      (kw) => subjectLower.includes(kw.toLowerCase()) || snippetLower.includes(kw.toLowerCase()),
    );

    return {
      isImportant: fromImportant || matchedKeywords.length > 0,
      matchedKeywords,
    };
  }

  private getHeader(message: EmailMessageData, name: string): string | undefined {
    return message.payload?.headers?.find(
      (h) => h.name.toLowerCase() === name.toLowerCase(),
    )?.value;
  }

  private extractEmail(header: string): string {
    // Extract email from "Name <email@example.com>" format
    const match = header.match(/<([^>]+)>/);
    return match ? match[1] : header;
  }

  private parseRecipients(header: string): string[] {
    return header
      .split(",")
      .map((r) => this.extractEmail(r.trim()))
      .filter(Boolean);
  }

  private cleanupProcessedIds(): void {
    const maxSize = 1000;
    if (this.trigger.processedMessageIds.size > maxSize) {
      const idsArray = Array.from(this.trigger.processedMessageIds);
      const toRemove = idsArray.slice(0, idsArray.length - maxSize);
      for (const id of toRemove) {
        this.trigger.processedMessageIds.delete(id);
      }
    }
  }

  private async fireEvent(event: EmailTriggerEvent): Promise<void> {
    this.trigger.lastFired = new Date();
    this.trigger.fireCount++;

    if (this.eventHandler) {
      await this.eventHandler(event);
    }
  }

  // --------------------------------------------------------------------------
  // Configuration
  // --------------------------------------------------------------------------

  setEmailApi(api: EmailApiProvider): void {
    this.emailApi = api;
    if (this.trigger.enabled && this.trigger.status === "error") {
      this.trigger.status = "active";
      this.trigger.lastError = undefined;
    }
  }

  updateConfig(config: Partial<EmailTriggerConfig>): void {
    this.trigger.config = { ...this.trigger.config, ...config };

    if (config.enabled !== undefined) {
      this.trigger.enabled = config.enabled;
      if (!config.enabled) {
        this.stop();
      } else if (!this.pollInterval && this.eventHandler) {
        this.start(this.eventHandler, this.emailApi ?? undefined);
      }
    }

    // Restart polling if interval changed
    if (config.pollIntervalMs !== undefined && this.pollInterval) {
      this.stop();
      if (this.eventHandler) {
        this.start(this.eventHandler, this.emailApi ?? undefined);
      }
    }
  }

  setEnabled(enabled: boolean): void {
    this.updateConfig({ enabled });
  }

  addImportantSender(sender: string): void {
    const senders = this.trigger.config.importantSenders ?? [];
    if (!senders.includes(sender)) {
      this.updateConfig({ importantSenders: [...senders, sender] });
    }
  }

  removeImportantSender(sender: string): void {
    const senders = this.trigger.config.importantSenders ?? [];
    this.updateConfig({ importantSenders: senders.filter((s) => s !== sender) });
  }

  addKeyword(keyword: string): void {
    const keywords = this.trigger.config.keywords ?? [];
    if (!keywords.includes(keyword)) {
      this.updateConfig({ keywords: [...keywords, keyword] });
    }
  }

  removeKeyword(keyword: string): void {
    const keywords = this.trigger.config.keywords ?? [];
    this.updateConfig({ keywords: keywords.filter((k) => k !== keyword) });
  }

  // --------------------------------------------------------------------------
  // Status
  // --------------------------------------------------------------------------

  getStatus(): {
    id: string;
    kind: string;
    status: string;
    enabled: boolean;
    config: EmailTriggerConfig;
    lastFired?: Date;
    fireCount: number;
    processedCount: number;
    hasEmailApi: boolean;
    lastError?: string;
  } {
    return {
      id: this.trigger.id,
      kind: this.trigger.kind,
      status: this.trigger.status,
      enabled: this.trigger.enabled,
      config: this.trigger.config,
      lastFired: this.trigger.lastFired,
      fireCount: this.trigger.fireCount,
      processedCount: this.trigger.processedMessageIds.size,
      hasEmailApi: this.emailApi !== null,
      lastError: this.trigger.lastError,
    };
  }
}
