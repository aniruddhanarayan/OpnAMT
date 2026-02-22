/**
 * Autonomous Task System - Type Definitions
 *
 * Defines types for autonomous tasks, triggers, actions, and policies
 * that enable proactive AI agent behavior.
 */

// ============================================================================
// Autonomy Levels
// ============================================================================

/**
 * Autonomy level determines how much independent action the agent can take.
 */
export type AutonomyLevel =
  | "off" // No autonomous actions
  | "notify" // Only send notifications, no actions
  | "suggest" // Suggest actions, require approval for all
  | "limited" // Execute pre-authorized actions, ask for others
  | "supervised" // Execute most actions with logging, ask for sensitive
  | "autonomous"; // Full autonomy with audit logging

/**
 * Action categories for pre-authorization policies.
 */
export type ActionCategory =
  | "calendar:read"
  | "calendar:create"
  | "calendar:modify"
  | "calendar:delete"
  | "email:read"
  | "email:send"
  | "email:draft"
  | "notification:send"
  | "message:send"
  | "exec:safe"
  | "exec:elevated"
  | "browser:navigate"
  | "browser:interact"
  | "file:read"
  | "file:write"
  | "memory:read"
  | "memory:write";

// ============================================================================
// Task Triggers
// ============================================================================

/**
 * Event types that can trigger autonomous tasks.
 */
export type AutonomousEventType =
  // Calendar events
  | "calendar:event_starting"
  | "calendar:event_reminder"
  | "calendar:event_created"
  | "calendar:event_updated"
  | "calendar:event_cancelled"
  // Email events
  | "email:received"
  | "email:important"
  | "email:from_vip"
  | "email:keyword_match"
  // Location events
  | "location:changed"
  | "location:arrived"
  | "location:departed"
  | "location:geofence_enter"
  | "location:geofence_exit"
  // Time events
  | "time:morning"
  | "time:evening"
  | "time:custom"
  // Device events
  | "device:connected"
  | "device:disconnected"
  | "device:battery_low"
  // Pattern events
  | "pattern:detected"
  | "pattern:anomaly"
  // System events
  | "system:startup"
  | "system:idle"
  | "system:active";

/**
 * Task trigger configuration - when should a task run?
 */
export type AutonomousTaskTrigger =
  | { kind: "time"; atMs: number } // One-shot at specific timestamp
  | { kind: "interval"; everyMs: number; anchorMs?: number } // Recurring interval
  | { kind: "cron"; expr: string; tz?: string } // Cron expression
  | { kind: "event"; eventType: AutonomousEventType; filter?: Record<string, unknown> } // Event-driven
  | { kind: "condition"; evaluator: string; params?: Record<string, unknown> } // Custom condition
  | { kind: "routine"; routineId: string }; // Part of a routine

// ============================================================================
// Task Actions
// ============================================================================

/**
 * Task priority levels.
 */
export type AutonomousTaskPriority = "critical" | "high" | "normal" | "low" | "background";

/**
 * Actions that autonomous tasks can perform.
 */
export type AutonomousTaskAction =
  | {
      kind: "agent_turn";
      message: string;
      model?: string;
      deliver?: boolean;
      channel?: string;
      to?: string;
    }
  | {
      kind: "notification";
      message: string;
      title?: string;
      channel?: string;
      to?: string;
      priority?: "normal" | "urgent";
      actions?: NotificationAction[];
    }
  | {
      kind: "tool_call";
      tool: string;
      params: Record<string, unknown>;
    }
  | {
      kind: "routine";
      routineId: string;
    }
  | {
      kind: "webhook";
      url: string;
      method?: "GET" | "POST";
      headers?: Record<string, string>;
      body?: unknown;
    };

/**
 * Action buttons for notifications.
 */
export type NotificationAction = {
  id: string;
  label: string;
  action: AutonomousTaskAction;
};

// ============================================================================
// Task Conditions
// ============================================================================

/**
 * Conditions that must be met for a task to execute.
 */
export type AutonomousCondition =
  | { kind: "time_range"; startHour: number; endHour: number; tz?: string }
  | { kind: "day_of_week"; days: number[] } // 0=Sunday, 6=Saturday
  | { kind: "location"; lat: number; lng: number; radiusMeters: number }
  | { kind: "device_connected"; deviceId?: string }
  | { kind: "idle_time"; minMinutes: number }
  | { kind: "not_busy"; checkCalendar?: boolean }
  | { kind: "custom"; evaluator: string; params?: Record<string, unknown> };

// ============================================================================
// Autonomous Task
// ============================================================================

/**
 * Status of last task execution.
 */
export type TaskExecutionStatus = "ok" | "error" | "skipped" | "pending_approval" | "denied";

/**
 * Full autonomous task definition.
 */
export type AutonomousTask = {
  /** Unique task identifier */
  id: string;
  /** Human-readable task name */
  name: string;
  /** Optional description */
  description?: string;
  /** Whether the task is enabled */
  enabled: boolean;
  /** Task priority */
  priority: AutonomousTaskPriority;
  /** When/how the task is triggered */
  trigger: AutonomousTaskTrigger;
  /** What action to perform */
  action: AutonomousTaskAction;
  /** Additional conditions that must be met */
  conditions?: AutonomousCondition[];
  /** Autonomy level required for this task */
  autonomyLevel: AutonomyLevel;
  /** Whether this task is pre-authorized (skip approval) */
  preAuthorized: boolean;
  /** Action category for authorization checks */
  actionCategory?: ActionCategory;
  /** Task metadata */
  metadata?: Record<string, unknown>;
  /** Creation timestamp */
  createdAtMs: number;
  /** Last update timestamp */
  updatedAtMs: number;
  /** Task execution state */
  state?: AutonomousTaskState;
};

/**
 * Runtime state of a task.
 */
export type AutonomousTaskState = {
  /** Next scheduled run time */
  nextRunAtMs?: number;
  /** Currently running timestamp */
  runningAtMs?: number;
  /** Last run timestamp */
  lastRunAtMs?: number;
  /** Last execution status */
  lastStatus?: TaskExecutionStatus;
  /** Last error message if failed */
  lastError?: string;
  /** Last run duration */
  lastDurationMs?: number;
  /** Total run count */
  runCount: number;
  /** Consecutive failure count */
  failureCount: number;
};

// ============================================================================
// Task Creation Input
// ============================================================================

/**
 * Input for creating a new autonomous task.
 */
export type AutonomousTaskCreate = Omit<AutonomousTask, "id" | "createdAtMs" | "updatedAtMs" | "state">;

/**
 * Input for updating an existing task.
 */
export type AutonomousTaskUpdate = Partial<Omit<AutonomousTask, "id" | "createdAtMs">>;

// ============================================================================
// Task Execution Context
// ============================================================================

/**
 * Context passed to task execution.
 */
export type TaskExecutionContext = {
  taskId: string;
  taskName: string;
  triggerId?: string;
  triggerEvent?: AutonomousEventType;
  triggerPayload?: Record<string, unknown>;
  autonomyLevel: AutonomyLevel;
  preAuthorized: boolean;
  actionCategory?: ActionCategory;
  startedAtMs: number;
};

/**
 * Result of task execution.
 */
export type TaskExecutionResult = {
  status: TaskExecutionStatus;
  error?: string;
  durationMs: number;
  output?: unknown;
  approvalId?: string;
  deniedReason?: string;
};

// ============================================================================
// Audit Log Entry
// ============================================================================

/**
 * Audit log entry for autonomous actions.
 */
export type AutonomyAuditEntry = {
  /** Unique entry ID */
  id: string;
  /** Timestamp */
  ts: number;
  /** Task ID */
  taskId: string;
  /** Task name */
  taskName: string;
  /** Action category */
  category?: ActionCategory;
  /** Autonomy level at execution */
  autonomyLevel: AutonomyLevel;
  /** Whether action was pre-authorized */
  preAuthorized: boolean;
  /** Execution status */
  status: TaskExecutionStatus;
  /** Action details */
  action: AutonomousTaskAction;
  /** Trigger that initiated the task */
  trigger?: AutonomousTaskTrigger;
  /** Approval details if applicable */
  approval?: {
    required: boolean;
    approvalId?: string;
    approvedBy?: string;
    approvedAtMs?: number;
    deniedReason?: string;
  };
  /** Execution duration */
  durationMs?: number;
  /** Error details if failed */
  error?: string;
  /** Additional context */
  context?: Record<string, unknown>;
};
