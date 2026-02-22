/**
 * Routine System
 *
 * Scheduled and event-triggered workflows for autonomous operation.
 */

// Types
export * from "./routine-types.js";

// Store
export {
  RoutineStore,
  getRoutineStore,
  resetRoutineStore,
} from "./routine-store.js";

// Manager
export {
  RoutineManager,
  DEFAULT_ROUTINE_MANAGER_CONFIG,
  getRoutineManager,
  resetRoutineManager,
  registerAction,
  getRegisteredActions,
} from "./routine-manager.js";

// Built-in Routines
export {
  // Morning
  createMorningRoutine,
  MORNING_ROUTINE,
  // Evening
  createEveningRoutine,
  EVENING_ROUTINE,
  // Meeting Prep
  createMeetingPrepRoutine,
  createMeetingReminderRoutine,
  MEETING_PREP_ROUTINE,
  MEETING_REMINDER_ROUTINE,
  // Registry
  BUILT_IN_ROUTINES,
  getBuiltInRoutine,
  getAllBuiltInRoutines,
  getBuiltInRoutineIds,
  createBuiltInRoutines,
  type BuiltInRoutineId,
} from "./built-in/index.js";
