/**
 * Evening Summary Routine
 *
 * Delivers an evening summary of the day and upcoming events.
 */

import type { RoutineDefinition } from "../routine-types.js";

/**
 * Create evening summary routine definition
 */
export function createEveningRoutine(options: {
  hour?: number;
  minute?: number;
  timezone?: string;
  channel?: string;
  to?: string;
} = {}): RoutineDefinition {
  return {
    id: "built-in:evening",
    name: "Evening Summary",
    description: "Delivers an evening summary with day recap and tomorrow's preview",
    enabled: true,
    trigger: {
      kind: "time",
      hour: options.hour ?? 21,
      minute: options.minute ?? 0,
      timezone: options.timezone,
    },
    steps: [
      {
        name: "fetch_today_events",
        description: "Get events that happened today",
        action: {
          kind: "fetch_calendar",
          calendarId: "primary",
          timeRangeHours: -24, // Look back
        },
        onFailure: "continue",
      },
      {
        name: "fetch_tomorrow_events",
        description: "Get tomorrow's calendar events",
        action: {
          kind: "fetch_calendar",
          calendarId: "primary",
          timeRangeHours: 24,
          startOffset: 24, // Start from tomorrow
        },
        onFailure: "continue",
      },
      {
        name: "fetch_pending_tasks",
        description: "Get incomplete tasks",
        action: {
          kind: "fetch_tasks",
          filter: "incomplete",
          maxResults: 10,
        },
        onFailure: "continue",
      },
      {
        name: "compile_summary",
        description: "Compile the evening summary",
        action: {
          kind: "compile_briefing",
          template: "evening",
          includeDayRecap: true,
          includeTomorrowPreview: true,
          includePendingTasks: true,
        },
        onFailure: "continue",
      },
      {
        name: "send_notification",
        description: "Send the summary notification",
        action: {
          kind: "notify",
          message: "{{summary}}",
          channel: options.channel,
          to: options.to,
          priority: "low",
        },
        onFailure: "abort",
      },
    ],
    notifyOnStart: false,
    notifyOnComplete: false,
    tags: ["summary", "evening", "built-in"],
    config: {
      includeDayRecap: true,
      includeTomorrowPreview: true,
      includePendingTasks: true,
    },
  };
}

/**
 * Default evening routine instance
 */
export const EVENING_ROUTINE = createEveningRoutine();
