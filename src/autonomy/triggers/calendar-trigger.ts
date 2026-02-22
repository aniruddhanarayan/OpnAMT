/**
 * Calendar Trigger
 *
 * Monitors calendar events and fires triggers for reminders and event starts.
 * Integrates with Google Workspace plugin for calendar access.
 */

import type {
  CalendarTrigger,
  CalendarTriggerConfig,
  CalendarTriggerEvent,
  CalendarWatchedEvent,
  TriggerEventHandler,
} from "./trigger-types.js";

// ============================================================================
// Default Configuration
// ============================================================================

export const DEFAULT_CALENDAR_TRIGGER_CONFIG: CalendarTriggerConfig = {
  enabled: true,
  pollIntervalMs: 60000, // 1 minute
  reminderWindowMinutes: 15,
  accounts: undefined, // Use default account
  calendarIds: ["primary"],
};

// ============================================================================
// Calendar Event Interface (from Google Workspace)
// ============================================================================

export type CalendarEventData = {
  id: string;
  calendarId?: string;
  summary?: string;
  description?: string;
  start?: { dateTime?: string; date?: string };
  end?: { dateTime?: string; date?: string };
  htmlLink?: string;
  hangoutLink?: string;
  conferenceData?: {
    entryPoints?: Array<{ entryPointType: string; uri: string }>;
  };
  attendees?: Array<{ email: string; responseStatus?: string }>;
};

// ============================================================================
// Calendar API Interface
// ============================================================================

export type CalendarApiProvider = {
  listEvents(params: {
    calendarId: string;
    timeMin: string;
    timeMax: string;
    maxResults?: number;
    orderBy?: string;
    accountId?: string;
  }): Promise<{ items?: CalendarEventData[] }>;
};

// ============================================================================
// Calendar Trigger Implementation
// ============================================================================

export class CalendarTriggerManager {
  private trigger: CalendarTrigger;
  private pollInterval: ReturnType<typeof setInterval> | null = null;
  private eventHandler: TriggerEventHandler | null = null;
  private calendarApi: CalendarApiProvider | null = null;

  constructor(config: Partial<CalendarTriggerConfig> = {}) {
    const fullConfig = { ...DEFAULT_CALENDAR_TRIGGER_CONFIG, ...config };

    this.trigger = {
      id: "calendar-trigger",
      name: "Calendar Event Trigger",
      kind: "calendar",
      enabled: fullConfig.enabled,
      status: fullConfig.enabled ? "active" : "disabled",
      fireCount: 0,
      config: fullConfig,
      watchedEvents: new Map(),
    };
  }

  // --------------------------------------------------------------------------
  // Lifecycle
  // --------------------------------------------------------------------------

  start(handler: TriggerEventHandler, calendarApi?: CalendarApiProvider): void {
    if (this.pollInterval) {
      return; // Already running
    }

    this.eventHandler = handler;
    this.calendarApi = calendarApi ?? null;
    this.trigger.status = this.calendarApi ? "active" : "error";

    if (!this.calendarApi) {
      this.trigger.lastError = "No calendar API provider configured";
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
  // Calendar Polling
  // --------------------------------------------------------------------------

  private async pollAndCheck(): Promise<void> {
    if (!this.trigger.enabled || !this.eventHandler || !this.calendarApi) {
      return;
    }

    const now = new Date();
    const windowEnd = new Date(now.getTime() + this.trigger.config.reminderWindowMinutes * 60 * 1000);

    // Extend window to also catch events that just ended (for cleanup)
    const lookbackStart = new Date(now.getTime() - 30 * 60 * 1000); // 30 minutes ago

    const calendarIds = this.trigger.config.calendarIds ?? ["primary"];

    for (const calendarId of calendarIds) {
      try {
        const result = await this.calendarApi.listEvents({
          calendarId,
          timeMin: lookbackStart.toISOString(),
          timeMax: windowEnd.toISOString(),
          maxResults: 50,
          orderBy: "startTime",
          accountId: this.trigger.config.accounts?.[0],
        });

        const events = result.items ?? [];
        await this.processEvents(events, calendarId, now);
      } catch (err) {
        // Log error but continue with other calendars
        console.error(`Calendar trigger error for ${calendarId}:`, err);
      }
    }

    // Clean up old watched events
    this.cleanupWatchedEvents(now);
  }

  private async processEvents(
    events: CalendarEventData[],
    calendarId: string,
    now: Date,
  ): Promise<void> {
    for (const event of events) {
      if (!event.id || !event.start?.dateTime) {
        continue; // Skip all-day events or invalid events
      }

      const startTime = new Date(event.start.dateTime);
      const endTime = event.end?.dateTime ? new Date(event.end.dateTime) : startTime;
      const eventKey = `${calendarId}:${event.id}`;

      // Get or create watched event
      let watched = this.trigger.watchedEvents.get(eventKey);

      if (!watched) {
        watched = {
          eventId: event.id,
          calendarId,
          summary: event.summary ?? "Untitled Event",
          startTime,
          endTime,
          reminderSent: false,
          startingSent: false,
          meetLink: this.extractMeetLink(event),
          attendees: event.attendees?.map((a) => a.email),
        };
        this.trigger.watchedEvents.set(eventKey, watched);
      }

      // Calculate minutes until start
      const minutesUntilStart = (startTime.getTime() - now.getTime()) / (60 * 1000);

      // Check for reminder trigger (within window but not started)
      if (
        minutesUntilStart > 0 &&
        minutesUntilStart <= this.trigger.config.reminderWindowMinutes &&
        !watched.reminderSent
      ) {
        watched.reminderSent = true;
        await this.fireEvent({
          type: "calendar:event_reminder",
          eventId: event.id,
          calendarId,
          summary: watched.summary,
          startTime,
          endTime,
          meetLink: watched.meetLink,
          attendees: watched.attendees,
          minutesUntilStart: Math.round(minutesUntilStart),
        });
      }

      // Check for event starting trigger (within 2 minutes of start)
      if (minutesUntilStart > -2 && minutesUntilStart <= 2 && !watched.startingSent) {
        watched.startingSent = true;
        await this.fireEvent({
          type: "calendar:event_starting",
          eventId: event.id,
          calendarId,
          summary: watched.summary,
          startTime,
          endTime,
          meetLink: watched.meetLink,
          attendees: watched.attendees,
          minutesUntilStart: Math.round(minutesUntilStart),
        });
      }

      // Check for event ended trigger
      const minutesSinceEnd = (now.getTime() - endTime.getTime()) / (60 * 1000);
      if (minutesSinceEnd > 0 && minutesSinceEnd <= 5) {
        // Fire ended event once (check if we haven't already)
        const endedKey = `${eventKey}:ended`;
        if (!this.trigger.watchedEvents.has(endedKey)) {
          // Mark as fired by creating a dummy entry
          this.trigger.watchedEvents.set(endedKey, {
            ...watched,
            eventId: `${event.id}:ended`,
          });

          await this.fireEvent({
            type: "calendar:event_ended",
            eventId: event.id,
            calendarId,
            summary: watched.summary,
            startTime,
            endTime,
            meetLink: watched.meetLink,
            attendees: watched.attendees,
          });
        }
      }
    }
  }

  private extractMeetLink(event: CalendarEventData): string | undefined {
    // Check hangoutLink first
    if (event.hangoutLink) {
      return event.hangoutLink;
    }

    // Check conferenceData entry points
    const videoEntry = event.conferenceData?.entryPoints?.find(
      (ep) => ep.entryPointType === "video",
    );
    return videoEntry?.uri;
  }

  private cleanupWatchedEvents(now: Date): void {
    const cutoff = new Date(now.getTime() - 60 * 60 * 1000); // 1 hour ago

    for (const [key, watched] of this.trigger.watchedEvents) {
      if (watched.endTime < cutoff) {
        this.trigger.watchedEvents.delete(key);
      }
    }
  }

  private async fireEvent(event: CalendarTriggerEvent): Promise<void> {
    this.trigger.lastFired = new Date();
    this.trigger.fireCount++;

    if (this.eventHandler) {
      await this.eventHandler(event);
    }
  }

  // --------------------------------------------------------------------------
  // Configuration
  // --------------------------------------------------------------------------

  setCalendarApi(api: CalendarApiProvider): void {
    this.calendarApi = api;
    if (this.trigger.enabled && this.trigger.status === "error") {
      this.trigger.status = "active";
      this.trigger.lastError = undefined;
    }
  }

  updateConfig(config: Partial<CalendarTriggerConfig>): void {
    this.trigger.config = { ...this.trigger.config, ...config };

    if (config.enabled !== undefined) {
      this.trigger.enabled = config.enabled;
      if (!config.enabled) {
        this.stop();
      } else if (!this.pollInterval && this.eventHandler) {
        this.start(this.eventHandler, this.calendarApi ?? undefined);
      }
    }

    // Restart polling if interval changed
    if (config.pollIntervalMs !== undefined && this.pollInterval) {
      this.stop();
      if (this.eventHandler) {
        this.start(this.eventHandler, this.calendarApi ?? undefined);
      }
    }
  }

  setEnabled(enabled: boolean): void {
    this.updateConfig({ enabled });
  }

  // --------------------------------------------------------------------------
  // Status
  // --------------------------------------------------------------------------

  getStatus(): {
    id: string;
    kind: string;
    status: string;
    enabled: boolean;
    config: CalendarTriggerConfig;
    lastFired?: Date;
    fireCount: number;
    watchedEventCount: number;
    hasCalendarApi: boolean;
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
      watchedEventCount: this.trigger.watchedEvents.size,
      hasCalendarApi: this.calendarApi !== null,
      lastError: this.trigger.lastError,
    };
  }

  getWatchedEvents(): CalendarWatchedEvent[] {
    return Array.from(this.trigger.watchedEvents.values());
  }
}
