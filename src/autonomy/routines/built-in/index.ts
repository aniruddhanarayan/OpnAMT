/**
 * Built-in Routines
 *
 * Pre-configured routines for common use cases.
 */

import type { RoutineDefinition } from "../routine-types.js";
import { createMorningRoutine, MORNING_ROUTINE } from "./morning.js";
import { createEveningRoutine, EVENING_ROUTINE } from "./evening.js";
import {
  createMeetingPrepRoutine,
  createMeetingReminderRoutine,
  MEETING_PREP_ROUTINE,
  MEETING_REMINDER_ROUTINE,
} from "./meeting-prep.js";

// ============================================================================
// Export Individual Routines
// ============================================================================

export {
  createMorningRoutine,
  MORNING_ROUTINE,
} from "./morning.js";

export {
  createEveningRoutine,
  EVENING_ROUTINE,
} from "./evening.js";

export {
  createMeetingPrepRoutine,
  createMeetingReminderRoutine,
  MEETING_PREP_ROUTINE,
  MEETING_REMINDER_ROUTINE,
} from "./meeting-prep.js";

// ============================================================================
// Routine Registry
// ============================================================================

export type BuiltInRoutineId =
  | "morning"
  | "evening"
  | "meeting-prep"
  | "meeting-reminder";

/**
 * Map of built-in routine IDs to their definitions
 */
export const BUILT_IN_ROUTINES: Record<BuiltInRoutineId, RoutineDefinition> = {
  "morning": MORNING_ROUTINE,
  "evening": EVENING_ROUTINE,
  "meeting-prep": MEETING_PREP_ROUTINE,
  "meeting-reminder": MEETING_REMINDER_ROUTINE,
};

/**
 * Get a built-in routine by ID
 */
export function getBuiltInRoutine(id: BuiltInRoutineId): RoutineDefinition | undefined {
  return BUILT_IN_ROUTINES[id];
}

/**
 * Get all built-in routines
 */
export function getAllBuiltInRoutines(): RoutineDefinition[] {
  return Object.values(BUILT_IN_ROUTINES);
}

/**
 * Get built-in routine IDs
 */
export function getBuiltInRoutineIds(): BuiltInRoutineId[] {
  return Object.keys(BUILT_IN_ROUTINES) as BuiltInRoutineId[];
}

// ============================================================================
// Custom Routine Creation Helpers
// ============================================================================

/**
 * Create built-in routines with custom options
 */
export function createBuiltInRoutines(options: {
  morningHour?: number;
  eveningHour?: number;
  timezone?: string;
  channel?: string;
  to?: string;
  enabled?: {
    morning?: boolean;
    evening?: boolean;
    meetingPrep?: boolean;
    meetingReminder?: boolean;
  };
} = {}): RoutineDefinition[] {
  const routines: RoutineDefinition[] = [];

  if (options.enabled?.morning !== false) {
    const morning = createMorningRoutine({
      hour: options.morningHour,
      timezone: options.timezone,
      channel: options.channel,
      to: options.to,
    });
    routines.push(morning);
  }

  if (options.enabled?.evening !== false) {
    const evening = createEveningRoutine({
      hour: options.eveningHour,
      timezone: options.timezone,
      channel: options.channel,
      to: options.to,
    });
    routines.push(evening);
  }

  if (options.enabled?.meetingPrep !== false) {
    const meetingPrep = createMeetingPrepRoutine({
      channel: options.channel,
      to: options.to,
    });
    routines.push(meetingPrep);
  }

  if (options.enabled?.meetingReminder !== false) {
    const meetingReminder = createMeetingReminderRoutine({
      channel: options.channel,
      to: options.to,
    });
    routines.push(meetingReminder);
  }

  return routines;
}
