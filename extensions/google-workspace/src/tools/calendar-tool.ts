import { Type, type Static } from "@sinclair/typebox";
import type { OpnamtPluginApi } from "../../../../src/plugins/types.js";
import type { GoogleWorkspacePluginConfig } from "../types.config.js";
import { resolveAccount } from "../accounts.js";
import * as calendarApi from "../api/calendar.js";

const CalendarToolSchema = Type.Object({
  action: Type.Union([
    Type.Literal("create_event"),
    Type.Literal("list_events"),
    Type.Literal("get_event"),
    Type.Literal("update_event"),
    Type.Literal("delete_event"),
    Type.Literal("find_free_time"),
  ], { description: "The calendar action to perform" }),

  // Event identification
  calendarId: Type.Optional(Type.String({ description: "Calendar ID (default: primary)" })),
  eventId: Type.Optional(Type.String({ description: "Event ID for get/update/delete operations" })),

  // Query parameters (for list_events)
  timeMin: Type.Optional(Type.String({ description: "Start time filter (ISO 8601)" })),
  timeMax: Type.Optional(Type.String({ description: "End time filter (ISO 8601)" })),
  maxResults: Type.Optional(Type.Number({ description: "Maximum number of events to return" })),
  query: Type.Optional(Type.String({ description: "Free-text search query" })),

  // Event creation/update parameters
  summary: Type.Optional(Type.String({ description: "Event title/summary" })),
  description: Type.Optional(Type.String({ description: "Event description" })),
  location: Type.Optional(Type.String({ description: "Event location" })),
  start: Type.Optional(Type.String({ description: "Event start time (ISO 8601)" })),
  end: Type.Optional(Type.String({ description: "Event end time (ISO 8601)" })),
  attendees: Type.Optional(Type.Array(Type.String(), { description: "Attendee email addresses" })),

  // Meet integration
  addMeetLink: Type.Optional(Type.Boolean({ description: "Add Google Meet video conference link" })),

  // Account selection
  accountId: Type.Optional(Type.String({ description: "Google account ID to use" })),
});

type CalendarToolParams = Static<typeof CalendarToolSchema>;

export function createCalendarTool(api: OpnamtPluginApi) {
  const pluginConfig = (api.pluginConfig ?? {}) as GoogleWorkspacePluginConfig;
  const calendarConfig = pluginConfig.calendar ?? {};

  return {
    name: "google_calendar",
    description: `Schedule and manage Google Calendar events with optional Google Meet video conferencing.

Actions:
- create_event: Create a new calendar event (optionally with Meet link)
- list_events: List upcoming events within a time range
- get_event: Get details of a specific event
- update_event: Modify an existing event
- delete_event: Cancel/delete an event
- find_free_time: Find available time slots

Example: Create a meeting with Meet link:
{ "action": "create_event", "summary": "Team Standup", "start": "2024-01-15T09:00:00", "end": "2024-01-15T09:30:00", "attendees": ["alice@example.com"], "addMeetLink": true }`,
    parameters: CalendarToolSchema,

    async execute(_id: string, params: Record<string, unknown>) {
      const args = params as CalendarToolParams;
      const account = resolveAccount(pluginConfig, args.accountId);

      if (!account) {
        throw new Error(
          "No Google Workspace account configured. Please configure an account in plugins.entries.google-workspace.config.accounts",
        );
      }

      const defaultMeet = calendarConfig.defaultMeetEnabled ?? false;
      const defaultCalendarId = calendarConfig.defaultCalendarId ?? "primary";

      switch (args.action) {
        case "create_event": {
          if (!args.summary) throw new Error("summary is required for create_event");
          if (!args.start) throw new Error("start time is required for create_event");
          if (!args.end) throw new Error("end time is required for create_event");

          const event = await calendarApi.createEvent(account, {
            calendarId: args.calendarId ?? defaultCalendarId,
            summary: args.summary,
            description: args.description,
            location: args.location,
            start: args.start,
            end: args.end,
            attendees: args.attendees,
            addMeetLink: args.addMeetLink ?? defaultMeet,
          });

          const meetLink = calendarApi.getMeetLink(event);
          return {
            content: [
              {
                type: "text",
                text: JSON.stringify(
                  {
                    success: true,
                    eventId: event.id,
                    summary: event.summary,
                    start: event.start,
                    end: event.end,
                    htmlLink: event.htmlLink,
                    meetLink,
                    attendees: event.attendees?.map((a) => a.email),
                  },
                  null,
                  2,
                ),
              },
            ],
            details: { event, meetLink },
          };
        }

        case "list_events": {
          const now = new Date().toISOString();
          const oneWeekLater = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();

          const result = await calendarApi.listEvents(account, {
            calendarId: args.calendarId ?? defaultCalendarId,
            timeMin: args.timeMin ?? now,
            timeMax: args.timeMax ?? oneWeekLater,
            maxResults: args.maxResults ?? 10,
            query: args.query,
            orderBy: "startTime",
          });

          const events = (result.items ?? []).map((e) => ({
            id: e.id,
            summary: e.summary,
            start: e.start,
            end: e.end,
            location: e.location,
            meetLink: calendarApi.getMeetLink(e),
            attendees: e.attendees?.map((a) => a.email),
          }));

          return {
            content: [{ type: "text", text: JSON.stringify({ events }, null, 2) }],
            details: { events: result.items },
          };
        }

        case "get_event": {
          if (!args.eventId) throw new Error("eventId is required for get_event");

          const event = await calendarApi.getEvent(
            account,
            args.eventId,
            args.calendarId ?? defaultCalendarId,
          );

          return {
            content: [
              {
                type: "text",
                text: JSON.stringify(
                  {
                    id: event.id,
                    summary: event.summary,
                    description: event.description,
                    start: event.start,
                    end: event.end,
                    location: event.location,
                    htmlLink: event.htmlLink,
                    meetLink: calendarApi.getMeetLink(event),
                    attendees: event.attendees?.map((a) => ({
                      email: a.email,
                      status: a.responseStatus,
                    })),
                    status: event.status,
                  },
                  null,
                  2,
                ),
              },
            ],
            details: { event },
          };
        }

        case "update_event": {
          if (!args.eventId) throw new Error("eventId is required for update_event");

          const event = await calendarApi.updateEvent(account, {
            calendarId: args.calendarId ?? defaultCalendarId,
            eventId: args.eventId,
            summary: args.summary,
            description: args.description,
            location: args.location,
            start: args.start,
            end: args.end,
            attendees: args.attendees,
            addMeetLink: args.addMeetLink,
          });

          return {
            content: [
              {
                type: "text",
                text: JSON.stringify(
                  {
                    success: true,
                    eventId: event.id,
                    summary: event.summary,
                    updated: true,
                    meetLink: calendarApi.getMeetLink(event),
                  },
                  null,
                  2,
                ),
              },
            ],
            details: { event },
          };
        }

        case "delete_event": {
          if (!args.eventId) throw new Error("eventId is required for delete_event");

          await calendarApi.deleteEvent(
            account,
            args.eventId,
            args.calendarId ?? defaultCalendarId,
          );

          return {
            content: [
              {
                type: "text",
                text: JSON.stringify({ success: true, deleted: args.eventId }, null, 2),
              },
            ],
            details: { deleted: args.eventId },
          };
        }

        case "find_free_time": {
          if (!args.timeMin) throw new Error("timeMin is required for find_free_time");
          if (!args.timeMax) throw new Error("timeMax is required for find_free_time");

          const freeBusy = await calendarApi.queryFreeBusy(account, {
            timeMin: args.timeMin,
            timeMax: args.timeMax,
            calendarIds: args.calendarId ? [args.calendarId] : ["primary"],
          });

          const busySlots = Object.values(freeBusy.calendars)
            .flatMap((cal) => cal.busy)
            .sort((a, b) => new Date(a.start).getTime() - new Date(b.start).getTime());

          return {
            content: [
              {
                type: "text",
                text: JSON.stringify(
                  {
                    timeRange: { start: args.timeMin, end: args.timeMax },
                    busySlots,
                    note: "Busy slots shown; free time is everything else in the range",
                  },
                  null,
                  2,
                ),
              },
            ],
            details: { freeBusy },
          };
        }

        default:
          throw new Error(`Unknown action: ${args.action}`);
      }
    },
  };
}
