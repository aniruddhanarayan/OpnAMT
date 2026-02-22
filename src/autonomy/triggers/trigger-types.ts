/**
 * Trigger System Types
 *
 * Type definitions for the event trigger system.
 */

import type { AutonomousEventType } from "../task-types.js";

// ============================================================================
// Base Trigger Types
// ============================================================================

export type TriggerStatus = "active" | "paused" | "error" | "disabled";

export type BaseTrigger = {
  id: string;
  name: string;
  enabled: boolean;
  status: TriggerStatus;
  lastFired?: Date;
  lastError?: string;
  fireCount: number;
};

// ============================================================================
// Calendar Trigger
// ============================================================================

export type CalendarTriggerConfig = {
  enabled: boolean;
  pollIntervalMs: number;
  reminderWindowMinutes: number;
  accounts?: string[];
  calendarIds?: string[];
};

export type CalendarTrigger = BaseTrigger & {
  kind: "calendar";
  config: CalendarTriggerConfig;
  watchedEvents: Map<string, CalendarWatchedEvent>;
};

export type CalendarWatchedEvent = {
  eventId: string;
  calendarId: string;
  summary: string;
  startTime: Date;
  endTime: Date;
  reminderSent: boolean;
  startingSent: boolean;
  meetLink?: string;
  attendees?: string[];
};

export type CalendarTriggerEvent = {
  type: "calendar:event_reminder" | "calendar:event_starting" | "calendar:event_ended";
  eventId: string;
  calendarId: string;
  summary: string;
  startTime: Date;
  endTime: Date;
  meetLink?: string;
  attendees?: string[];
  minutesUntilStart?: number;
};

// ============================================================================
// Email Trigger
// ============================================================================

export type EmailTriggerConfig = {
  enabled: boolean;
  pollIntervalMs: number;
  importantSenders?: string[];
  keywords?: string[];
  accounts?: string[];
  labelIds?: string[];
};

export type EmailTrigger = BaseTrigger & {
  kind: "email";
  config: EmailTriggerConfig;
  lastMessageId?: string;
  processedMessageIds: Set<string>;
};

export type EmailTriggerEvent = {
  type: "email:received" | "email:important";
  messageId: string;
  threadId: string;
  from: string;
  to: string[];
  subject: string;
  snippet: string;
  receivedAt: Date;
  isImportant: boolean;
  matchedKeywords?: string[];
};

// ============================================================================
// Location Trigger
// ============================================================================

export type LocationTriggerConfig = {
  enabled: boolean;
  geofences: GeofenceConfig[];
};

export type GeofenceConfig = {
  id: string;
  name: string;
  lat: number;
  lng: number;
  radiusMeters: number;
  triggerOnEnter: boolean;
  triggerOnExit: boolean;
};

export type LocationTrigger = BaseTrigger & {
  kind: "location";
  config: LocationTriggerConfig;
  currentGeofences: Set<string>; // IDs of geofences currently inside
  lastKnownLocation?: {
    lat: number;
    lng: number;
    accuracy: number;
    timestamp: Date;
  };
};

export type LocationTriggerEvent = {
  type: "location:arrived" | "location:departed";
  geofenceId: string;
  geofenceName: string;
  lat: number;
  lng: number;
  timestamp: Date;
};

// ============================================================================
// Time Trigger
// ============================================================================

export type TimeTriggerConfig = {
  enabled: boolean;
  morningHour: number;
  eveningHour: number;
  timezone: string;
};

export type TimeTrigger = BaseTrigger & {
  kind: "time";
  config: TimeTriggerConfig;
  lastMorningFired?: Date;
  lastEveningFired?: Date;
};

export type TimeTriggerEvent = {
  type: "time:morning" | "time:evening";
  hour: number;
  minute: number;
  timezone: string;
  timestamp: Date;
};

// ============================================================================
// Pattern Trigger (for learned patterns)
// ============================================================================

export type PatternTriggerConfig = {
  enabled: boolean;
  detectSchedule: boolean;
  detectPreferences: boolean;
  minConfidence: number;
};

export type PatternTrigger = BaseTrigger & {
  kind: "pattern";
  config: PatternTriggerConfig;
  detectedPatterns: DetectedPattern[];
};

export type DetectedPattern = {
  id: string;
  type: "schedule" | "preference" | "behavior";
  description: string;
  confidence: number;
  lastObserved: Date;
  occurrences: number;
  data: Record<string, unknown>;
};

export type PatternTriggerEvent = {
  type: "pattern:detected" | "pattern:recurring";
  patternId: string;
  patternType: string;
  description: string;
  confidence: number;
  timestamp: Date;
};

// ============================================================================
// Union Types
// ============================================================================

export type Trigger =
  | CalendarTrigger
  | EmailTrigger
  | LocationTrigger
  | TimeTrigger
  | PatternTrigger;

export type TriggerEvent =
  | CalendarTriggerEvent
  | EmailTriggerEvent
  | LocationTriggerEvent
  | TimeTriggerEvent
  | PatternTriggerEvent;

export type TriggerEventHandler = (event: TriggerEvent) => void | Promise<void>;

// ============================================================================
// Trigger Manager Types
// ============================================================================

export type TriggerManagerConfig = {
  enabled: boolean;
  calendar?: CalendarTriggerConfig;
  email?: EmailTriggerConfig;
  location?: LocationTriggerConfig;
  time?: TimeTriggerConfig;
  patterns?: PatternTriggerConfig;
};

export type TriggerManagerStatus = {
  running: boolean;
  triggers: {
    id: string;
    kind: string;
    status: TriggerStatus;
    lastFired?: Date;
    fireCount: number;
  }[];
  totalEventsFired: number;
  lastEventAt?: Date;
};
