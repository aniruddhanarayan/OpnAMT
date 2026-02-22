import type { ResolvedGoogleWorkspaceAccount } from "../types.config.js";
import type { CalendarEvent, CalendarEventList } from "../types.js";
import { getAccessToken } from "../auth.js";

const CALENDAR_API_BASE = "https://www.googleapis.com/calendar/v3";

async function calendarFetch<T>(
  account: ResolvedGoogleWorkspaceAccount,
  endpoint: string,
  options: RequestInit = {},
): Promise<T> {
  const token = await getAccessToken(account);
  const url = `${CALENDAR_API_BASE}${endpoint}`;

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
    throw new Error(`Calendar API error (${response.status}): ${error}`);
  }

  if (response.status === 204) {
    return {} as T;
  }

  return response.json() as Promise<T>;
}

export type ListEventsParams = {
  calendarId?: string;
  timeMin?: string;
  timeMax?: string;
  maxResults?: number;
  query?: string;
  singleEvents?: boolean;
  orderBy?: "startTime" | "updated";
};

export async function listEvents(
  account: ResolvedGoogleWorkspaceAccount,
  params: ListEventsParams = {},
): Promise<CalendarEventList> {
  const calendarId = encodeURIComponent(params.calendarId ?? "primary");
  const searchParams = new URLSearchParams();

  if (params.timeMin) searchParams.set("timeMin", params.timeMin);
  if (params.timeMax) searchParams.set("timeMax", params.timeMax);
  if (params.maxResults) searchParams.set("maxResults", String(params.maxResults));
  if (params.query) searchParams.set("q", params.query);
  if (params.singleEvents !== false) searchParams.set("singleEvents", "true");
  if (params.orderBy) searchParams.set("orderBy", params.orderBy);

  const query = searchParams.toString();
  const endpoint = `/calendars/${calendarId}/events${query ? `?${query}` : ""}`;

  return calendarFetch<CalendarEventList>(account, endpoint);
}

export type CreateEventParams = {
  calendarId?: string;
  summary: string;
  description?: string;
  location?: string;
  start: string; // ISO 8601
  end: string; // ISO 8601
  timeZone?: string;
  attendees?: string[];
  addMeetLink?: boolean;
};

export async function createEvent(
  account: ResolvedGoogleWorkspaceAccount,
  params: CreateEventParams,
): Promise<CalendarEvent> {
  const calendarId = encodeURIComponent(params.calendarId ?? "primary");
  const timeZone = params.timeZone ?? Intl.DateTimeFormat().resolvedOptions().timeZone;

  const body: Record<string, unknown> = {
    summary: params.summary,
    start: { dateTime: params.start, timeZone },
    end: { dateTime: params.end, timeZone },
  };

  if (params.description) body.description = params.description;
  if (params.location) body.location = params.location;
  if (params.attendees?.length) {
    body.attendees = params.attendees.map((email) => ({ email }));
  }

  // Add Google Meet link
  if (params.addMeetLink) {
    body.conferenceData = {
      createRequest: {
        requestId: `meet-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
        conferenceSolutionKey: { type: "hangoutsMeet" },
      },
    };
  }

  const conferenceParam = params.addMeetLink ? "?conferenceDataVersion=1" : "";
  const endpoint = `/calendars/${calendarId}/events${conferenceParam}`;

  return calendarFetch<CalendarEvent>(account, endpoint, {
    method: "POST",
    body: JSON.stringify(body),
  });
}

export async function getEvent(
  account: ResolvedGoogleWorkspaceAccount,
  eventId: string,
  calendarId: string = "primary",
): Promise<CalendarEvent> {
  const calendar = encodeURIComponent(calendarId);
  const event = encodeURIComponent(eventId);
  return calendarFetch<CalendarEvent>(account, `/calendars/${calendar}/events/${event}`);
}

export type UpdateEventParams = {
  calendarId?: string;
  eventId: string;
  summary?: string;
  description?: string;
  location?: string;
  start?: string;
  end?: string;
  timeZone?: string;
  attendees?: string[];
  addMeetLink?: boolean;
};

export async function updateEvent(
  account: ResolvedGoogleWorkspaceAccount,
  params: UpdateEventParams,
): Promise<CalendarEvent> {
  const calendarId = encodeURIComponent(params.calendarId ?? "primary");
  const eventId = encodeURIComponent(params.eventId);
  const timeZone = params.timeZone ?? Intl.DateTimeFormat().resolvedOptions().timeZone;

  // First get the existing event
  const existing = await getEvent(account, params.eventId, params.calendarId);

  const body: Record<string, unknown> = {
    ...existing,
    summary: params.summary ?? existing.summary,
    description: params.description ?? existing.description,
    location: params.location ?? existing.location,
  };

  if (params.start) body.start = { dateTime: params.start, timeZone };
  if (params.end) body.end = { dateTime: params.end, timeZone };
  if (params.attendees) {
    body.attendees = params.attendees.map((email) => ({ email }));
  }

  if (params.addMeetLink && !existing.conferenceData) {
    body.conferenceData = {
      createRequest: {
        requestId: `meet-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
        conferenceSolutionKey: { type: "hangoutsMeet" },
      },
    };
  }

  const conferenceParam = params.addMeetLink && !existing.conferenceData ? "?conferenceDataVersion=1" : "";
  const endpoint = `/calendars/${calendarId}/events/${eventId}${conferenceParam}`;

  return calendarFetch<CalendarEvent>(account, endpoint, {
    method: "PUT",
    body: JSON.stringify(body),
  });
}

export async function deleteEvent(
  account: ResolvedGoogleWorkspaceAccount,
  eventId: string,
  calendarId: string = "primary",
): Promise<void> {
  const calendar = encodeURIComponent(calendarId);
  const event = encodeURIComponent(eventId);
  await calendarFetch<void>(account, `/calendars/${calendar}/events/${event}`, {
    method: "DELETE",
  });
}

export type FreeBusyParams = {
  timeMin: string;
  timeMax: string;
  calendarIds?: string[];
};

export type FreeBusyResponse = {
  calendars: Record<
    string,
    {
      busy: Array<{ start: string; end: string }>;
    }
  >;
};

export async function queryFreeBusy(
  account: ResolvedGoogleWorkspaceAccount,
  params: FreeBusyParams,
): Promise<FreeBusyResponse> {
  const body = {
    timeMin: params.timeMin,
    timeMax: params.timeMax,
    items: (params.calendarIds ?? ["primary"]).map((id) => ({ id })),
  };

  return calendarFetch<FreeBusyResponse>(account, "/freeBusy", {
    method: "POST",
    body: JSON.stringify(body),
  });
}

// Helper to extract Meet link from event
export function getMeetLink(event: CalendarEvent): string | null {
  // Check hangoutLink first (direct Meet link)
  if (event.hangoutLink) {
    return event.hangoutLink;
  }

  // Check conferenceData entry points
  const entryPoints = event.conferenceData?.entryPoints;
  if (entryPoints) {
    const videoEntry = entryPoints.find((e) => e.entryPointType === "video");
    if (videoEntry?.uri) {
      return videoEntry.uri;
    }
  }

  return null;
}
