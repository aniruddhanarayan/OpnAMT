/**
 * Trigger System
 *
 * Event-based triggers for autonomous operation.
 */

// Types
export * from "./trigger-types.js";

// Individual Triggers
export {
  TimeTriggerManager,
  DEFAULT_TIME_TRIGGER_CONFIG,
} from "./time-trigger.js";

export {
  CalendarTriggerManager,
  DEFAULT_CALENDAR_TRIGGER_CONFIG,
  type CalendarApiProvider,
  type CalendarEventData,
} from "./calendar-trigger.js";

export {
  EmailTriggerManager,
  DEFAULT_EMAIL_TRIGGER_CONFIG,
  type EmailApiProvider,
  type EmailMessageData,
} from "./email-trigger.js";

export {
  LocationTriggerManager,
  DEFAULT_LOCATION_TRIGGER_CONFIG,
  COMMON_GEOFENCES,
  type LocationUpdate,
} from "./location-trigger.js";

// Trigger Manager
export {
  TriggerManager,
  DEFAULT_TRIGGER_MANAGER_CONFIG,
  getTriggerManager,
  resetTriggerManager,
  type TriggerEventListener,
} from "./trigger-manager.js";
