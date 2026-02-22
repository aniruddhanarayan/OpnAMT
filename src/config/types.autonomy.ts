/**
 * Autonomy Configuration Types
 *
 * Configuration schema for autonomous operation features.
 */

import type { AutonomyLevel, ActionCategory } from "../autonomy/task-types.js";

// ============================================================================
// Main Autonomy Config
// ============================================================================

export type AutonomyConfig = {
  /** Enable autonomous operation */
  enabled?: boolean;

  /** Global autonomy level (caps all task autonomy) */
  level?: AutonomyLevel;

  /** Store path for autonomy data */
  store?: string;

  /** Pre-authorization policies */
  preAuth?: PreAuthorizationConfig;

  /** Notification preferences */
  notifications?: NotificationPreferencesConfig;

  /** Routine configurations */
  routines?: RoutinesConfig;

  /** Trigger configurations */
  triggers?: TriggersConfig;

  /** Learning and adaptation settings */
  learning?: LearningConfig;

  /** Safety and audit settings */
  safety?: SafetyConfig;
};

// ============================================================================
// Pre-Authorization Config
// ============================================================================

export type PreAuthorizationConfig = {
  /** Categories allowed without approval */
  allowed?: ActionCategory[];

  /** Categories that always require approval */
  requireApproval?: ActionCategory[];

  /** Default timeout for approval requests (ms) */
  approvalTimeoutMs?: number;

  /** Action when approval times out */
  fallbackAction?: "deny" | "queue" | "notify";

  /** Auto-allow actions from specific sources */
  autoAllowFrom?: string[];
};

// ============================================================================
// Notification Preferences Config
// ============================================================================

export type NotificationPreferencesConfig = {
  /** Enable proactive notifications */
  enabled?: boolean;

  /** Default notification channel */
  defaultChannel?: string;

  /** Default recipient */
  defaultTo?: string;

  /** Quiet hours configuration */
  quietHours?: {
    enabled?: boolean;
    start?: string; // HH:MM format
    end?: string; // HH:MM format
    timezone?: string;
    exceptUrgent?: boolean;
  };

  /** Rate limiting */
  rateLimit?: {
    maxPerHour?: number;
    maxPerDay?: number;
  };

  /** Per-category preferences */
  categories?: Record<string, {
    enabled?: boolean;
    minPriority?: string;
    channels?: string[];
  }>;
};

// ============================================================================
// Routines Config
// ============================================================================

export type RoutinesConfig = {
  /** Enable routine system */
  enabled?: boolean;

  /** Built-in routines to activate */
  builtIn?: string[];

  /** Custom routine definitions */
  custom?: Record<string, RoutineDefinition>;
};

export type RoutineDefinition = {
  /** Routine name */
  name: string;

  /** Description */
  description?: string;

  /** Whether routine is enabled */
  enabled?: boolean;

  /** Trigger configuration */
  trigger: {
    kind: "cron" | "time" | "event";
    expr?: string; // For cron
    hour?: number; // For time
    minute?: number;
    timezone?: string;
    eventType?: string; // For event
  };

  /** Steps to execute */
  steps: Array<{
    name: string;
    action: {
      kind: string;
      [key: string]: unknown;
    };
    onFailure?: "continue" | "skip_remaining" | "abort";
  }>;

  /** Notify on start */
  notifyOnStart?: boolean;

  /** Notify on complete */
  notifyOnComplete?: boolean;
};

// ============================================================================
// Triggers Config
// ============================================================================

export type TriggersConfig = {
  /** Enable trigger system */
  enabled?: boolean;

  /** Calendar trigger settings */
  calendar?: {
    enabled?: boolean;
    pollIntervalMs?: number;
    reminderWindowMinutes?: number;
    accounts?: string[];
  };

  /** Email trigger settings */
  email?: {
    enabled?: boolean;
    pollIntervalMs?: number;
    importantSenders?: string[];
    keywords?: string[];
    accounts?: string[];
  };

  /** Location trigger settings */
  location?: {
    enabled?: boolean;
    geofences?: GeofenceDefinition[];
  };

  /** Time-based trigger settings */
  time?: {
    enabled?: boolean;
    morningHour?: number;
    eveningHour?: number;
    timezone?: string;
  };

  /** Pattern-based triggers */
  patterns?: {
    enabled?: boolean;
    detectSchedule?: boolean;
    detectPreferences?: boolean;
  };
};

export type GeofenceDefinition = {
  id: string;
  name: string;
  lat: number;
  lng: number;
  radiusMeters: number;
  triggerOnEnter?: boolean;
  triggerOnExit?: boolean;
};

// ============================================================================
// Learning Config
// ============================================================================

export type LearningConfig = {
  /** Enable learning from interactions */
  enabled?: boolean;

  /** Track user preferences */
  trackPreferences?: boolean;

  /** Detect recurring patterns */
  detectPatterns?: boolean;

  /** Adapt behavior based on learning */
  adapt?: boolean;

  /** Retention period for learning data (days) */
  retentionDays?: number;

  /** Minimum confidence for pattern detection */
  minPatternConfidence?: number;
};

// ============================================================================
// Safety Config
// ============================================================================

export type SafetyConfig = {
  /** Enable audit logging */
  auditLog?: boolean;

  /** Audit log path */
  auditLogPath?: string;

  /** Maximum autonomous actions per hour */
  maxActionsPerHour?: number;

  /** Maximum autonomous actions per day */
  maxActionsPerDay?: number;

  /** Require confirmation for first-time actions */
  confirmNewActions?: boolean;

  /** Emergency stop phrase */
  emergencyStop?: string;

  /** Pause autonomy on consecutive failures */
  pauseOnFailureCount?: number;

  /** Categories to always log */
  alwaysLogCategories?: ActionCategory[];
};

// ============================================================================
// Default Configuration
// ============================================================================

export const DEFAULT_AUTONOMY_CONFIG: AutonomyConfig = {
  enabled: false, // Off by default for safety
  level: "limited",
  preAuth: {
    allowed: ["calendar:read", "email:read", "memory:read", "notification:send"],
    requireApproval: ["email:send", "exec:elevated", "file:write"],
    approvalTimeoutMs: 120000,
    fallbackAction: "notify",
  },
  notifications: {
    enabled: true,
    quietHours: {
      enabled: true,
      start: "22:00",
      end: "07:00",
      exceptUrgent: true,
    },
    rateLimit: {
      maxPerHour: 10,
      maxPerDay: 50,
    },
  },
  routines: {
    enabled: true,
    builtIn: [],
  },
  triggers: {
    enabled: true,
    calendar: {
      enabled: true,
      pollIntervalMs: 60000,
      reminderWindowMinutes: 15,
    },
    email: {
      enabled: false,
    },
    location: {
      enabled: false,
    },
    time: {
      enabled: true,
      morningHour: 7,
      eveningHour: 21,
    },
  },
  learning: {
    enabled: false,
    trackPreferences: true,
    detectPatterns: false,
    adapt: false,
    retentionDays: 90,
  },
  safety: {
    auditLog: true,
    maxActionsPerHour: 20,
    maxActionsPerDay: 100,
    confirmNewActions: true,
    pauseOnFailureCount: 5,
  },
};
