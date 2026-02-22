/**
 * Meeting Preparation Routine
 *
 * Triggered before meetings to prepare context and reminders.
 */

import type { RoutineDefinition } from "../routine-types.js";

/**
 * Create meeting prep routine definition
 */
export function createMeetingPrepRoutine(options: {
  minutesBefore?: number;
  channel?: string;
  to?: string;
  includeAgenda?: boolean;
  includePreviousNotes?: boolean;
} = {}): RoutineDefinition {
  return {
    id: "built-in:meeting-prep",
    name: "Meeting Preparation",
    description: "Prepares context and sends reminders before scheduled meetings",
    enabled: true,
    trigger: {
      kind: "event",
      eventType: "calendar:event_reminder",
    },
    steps: [
      {
        name: "get_event_details",
        description: "Fetch full event details",
        action: {
          kind: "get_calendar_event",
          eventId: "{{event.eventId}}",
          calendarId: "{{event.calendarId}}",
        },
        onFailure: "continue",
      },
      {
        name: "fetch_attendee_context",
        description: "Get context about meeting attendees",
        action: {
          kind: "fetch_contact_context",
          emails: "{{event.attendees}}",
          includeRecentInteractions: true,
        },
        onFailure: "continue",
      },
      {
        name: "search_related_emails",
        description: "Find related email threads",
        action: {
          kind: "fetch_email",
          query: "subject:{{event.summary}}",
          maxResults: 3,
        },
        onFailure: "continue",
      },
      {
        name: "search_related_notes",
        description: "Search for related notes or documents",
        action: {
          kind: "search_memory",
          query: "{{event.summary}}",
          maxResults: 5,
        },
        onFailure: "continue",
      },
      {
        name: "compile_prep_summary",
        description: "Compile meeting preparation summary",
        action: {
          kind: "compile_meeting_prep",
          eventSummary: "{{event.summary}}",
          startTime: "{{event.startTime}}",
          attendees: "{{event.attendees}}",
          meetLink: "{{event.meetLink}}",
          relatedEmails: "{{search_related_emails.output}}",
          relatedNotes: "{{search_related_notes.output}}",
          attendeeContext: "{{fetch_attendee_context.output}}",
        },
        onFailure: "continue",
      },
      {
        name: "send_reminder",
        description: "Send the meeting prep reminder",
        action: {
          kind: "notify",
          message: "{{prep_summary}}",
          channel: options.channel,
          to: options.to,
          priority: "high",
        },
        onFailure: "abort",
      },
    ],
    notifyOnStart: false,
    notifyOnComplete: false,
    tags: ["meeting", "preparation", "built-in"],
    config: {
      minutesBefore: options.minutesBefore ?? 10,
      includeAgenda: options.includeAgenda ?? true,
      includePreviousNotes: options.includePreviousNotes ?? true,
      includeAttendeeContext: true,
    },
  };
}

/**
 * Default meeting prep routine instance
 */
export const MEETING_PREP_ROUTINE = createMeetingPrepRoutine();

/**
 * Create a meeting reminder notification routine
 * Simpler version that just sends a reminder without the full prep
 */
export function createMeetingReminderRoutine(options: {
  minutesBefore?: number;
  channel?: string;
  to?: string;
} = {}): RoutineDefinition {
  return {
    id: "built-in:meeting-reminder",
    name: "Meeting Reminder",
    description: "Sends a simple reminder before meetings",
    enabled: true,
    trigger: {
      kind: "event",
      eventType: "calendar:event_reminder",
    },
    steps: [
      {
        name: "format_reminder",
        description: "Format the reminder message",
        action: {
          kind: "format_message",
          template: `📅 Meeting in {{event.minutesUntilStart}} minutes

**{{event.summary}}**

{{#if event.meetLink}}
🔗 Join: {{event.meetLink}}
{{/if}}

{{#if event.attendees}}
👥 Attendees: {{event.attendees}}
{{/if}}`,
        },
        onFailure: "continue",
      },
      {
        name: "send_reminder",
        description: "Send the reminder",
        action: {
          kind: "notify",
          message: "{{format_reminder.output}}",
          channel: options.channel,
          to: options.to,
          priority: "high",
        },
        onFailure: "abort",
      },
    ],
    notifyOnStart: false,
    notifyOnComplete: false,
    tags: ["meeting", "reminder", "built-in"],
    config: {
      minutesBefore: options.minutesBefore ?? 10,
    },
  };
}

/**
 * Default meeting reminder routine
 */
export const MEETING_REMINDER_ROUTINE = createMeetingReminderRoutine();
