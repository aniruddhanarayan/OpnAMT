/**
 * Morning Briefing Routine
 *
 * Delivers a morning briefing with calendar, weather, and task summary.
 */

import type { RoutineDefinition } from "../routine-types.js";

/**
 * Create morning briefing routine definition
 */
export function createMorningRoutine(options: {
  hour?: number;
  minute?: number;
  timezone?: string;
  channel?: string;
  to?: string;
} = {}): RoutineDefinition {
  return {
    id: "built-in:morning",
    name: "Morning Briefing",
    description: "Delivers a personalized morning briefing with calendar events, important emails, and tasks",
    enabled: true,
    trigger: {
      kind: "time",
      hour: options.hour ?? 7,
      minute: options.minute ?? 0,
      timezone: options.timezone,
    },
    steps: [
      {
        name: "fetch_calendar",
        description: "Get today's calendar events",
        action: {
          kind: "fetch_calendar",
          calendarId: "primary",
          timeRangeHours: 24,
        },
        onFailure: "continue",
      },
      {
        name: "fetch_emails",
        description: "Get unread important emails",
        action: {
          kind: "fetch_email",
          query: "is:unread is:important",
          maxResults: 5,
          onlyUnread: true,
        },
        onFailure: "continue",
      },
      {
        name: "compile_briefing",
        description: "Compile the morning briefing",
        action: {
          kind: "compile_briefing",
          template: "morning",
          includeWeather: true,
          includeCalendar: true,
          includeEmail: true,
          includeTasks: true,
        },
        onFailure: "continue",
      },
      {
        name: "send_notification",
        description: "Send the briefing notification",
        action: {
          kind: "notify",
          message: "{{briefing}}",
          channel: options.channel,
          to: options.to,
          priority: "normal",
        },
        onFailure: "abort",
      },
    ],
    notifyOnStart: false,
    notifyOnComplete: false,
    tags: ["briefing", "morning", "built-in"],
    config: {
      includeWeather: true,
      includeCalendar: true,
      includeEmail: true,
      includeTasks: true,
    },
  };
}

/**
 * Default morning routine instance
 */
export const MORNING_ROUTINE = createMorningRoutine();
