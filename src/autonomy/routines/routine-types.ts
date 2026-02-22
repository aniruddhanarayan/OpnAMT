/**
 * Routine System Types
 *
 * Type definitions for the routine/workflow system.
 */

// ============================================================================
// Routine Definition Types
// ============================================================================

export type RoutineStatus = "idle" | "running" | "paused" | "error" | "disabled";

export type RoutineTriggerKind = "cron" | "time" | "event" | "manual";

export type RoutineTrigger = {
  kind: RoutineTriggerKind;
  /** Cron expression (for kind: "cron") */
  expr?: string;
  /** Hour of day (for kind: "time") */
  hour?: number;
  /** Minute of hour (for kind: "time") */
  minute?: number;
  /** Timezone (for kind: "time" or "cron") */
  timezone?: string;
  /** Event type to listen for (for kind: "event") */
  eventType?: string;
  /** Event filter conditions (for kind: "event") */
  eventFilter?: Record<string, unknown>;
};

export type RoutineStepAction = {
  /** Action type identifier */
  kind: string;
  /** Action-specific parameters */
  [key: string]: unknown;
};

export type RoutineStep = {
  /** Step name/identifier */
  name: string;
  /** Step description */
  description?: string;
  /** Action to execute */
  action: RoutineStepAction;
  /** What to do if this step fails */
  onFailure?: "continue" | "skip_remaining" | "abort";
  /** Condition to check before running step */
  condition?: {
    kind: string;
    [key: string]: unknown;
  };
  /** Timeout for this step (ms) */
  timeoutMs?: number;
};

export type RoutineDefinition = {
  /** Unique routine ID */
  id: string;
  /** Human-readable name */
  name: string;
  /** Description of what the routine does */
  description?: string;
  /** Whether routine is enabled */
  enabled: boolean;
  /** Trigger configuration */
  trigger: RoutineTrigger;
  /** Steps to execute */
  steps: RoutineStep[];
  /** Send notification when routine starts */
  notifyOnStart?: boolean;
  /** Send notification when routine completes */
  notifyOnComplete?: boolean;
  /** Tags for categorization */
  tags?: string[];
  /** Routine-specific configuration */
  config?: Record<string, unknown>;
};

// ============================================================================
// Routine Execution Types
// ============================================================================

export type RoutineExecutionStatus =
  | "pending"
  | "running"
  | "completed"
  | "failed"
  | "aborted"
  | "timed_out";

export type StepExecutionResult = {
  stepName: string;
  status: "success" | "failed" | "skipped" | "timed_out";
  startedAt: Date;
  completedAt?: Date;
  durationMs?: number;
  output?: unknown;
  error?: string;
};

export type RoutineExecution = {
  /** Unique execution ID */
  id: string;
  /** Routine being executed */
  routineId: string;
  /** Execution status */
  status: RoutineExecutionStatus;
  /** When execution started */
  startedAt: Date;
  /** When execution completed */
  completedAt?: Date;
  /** Total duration in ms */
  durationMs?: number;
  /** Results for each step */
  stepResults: StepExecutionResult[];
  /** Trigger that started this execution */
  triggeredBy: string;
  /** Error message if failed */
  error?: string;
  /** Output/summary of execution */
  output?: unknown;
};

// ============================================================================
// Routine Manager Types
// ============================================================================

export type RoutineManagerConfig = {
  /** Enable routine system */
  enabled: boolean;
  /** Maximum concurrent routine executions */
  maxConcurrent: number;
  /** Default timeout for routines (ms) */
  defaultTimeoutMs: number;
  /** Store path for routine data */
  storePath?: string;
};

export type RoutineManagerStatus = {
  running: boolean;
  routineCount: number;
  enabledCount: number;
  activeExecutions: number;
  totalExecutions: number;
  lastExecutionAt?: Date;
};

// ============================================================================
// Action Registry Types
// ============================================================================

export type ActionExecutor = (
  params: Record<string, unknown>,
  context: ActionExecutionContext,
) => Promise<ActionResult>;

export type ActionExecutionContext = {
  routineId: string;
  executionId: string;
  stepName: string;
  previousResults: Map<string, unknown>;
};

export type ActionResult = {
  success: boolean;
  output?: unknown;
  error?: string;
};

// ============================================================================
// Built-in Action Types
// ============================================================================

export type NotifyActionParams = {
  kind: "notify";
  message: string;
  channel?: string;
  to?: string;
  priority?: "low" | "normal" | "high" | "urgent";
};

export type FetchCalendarActionParams = {
  kind: "fetch_calendar";
  calendarId?: string;
  timeRangeHours?: number;
};

export type FetchEmailActionParams = {
  kind: "fetch_email";
  query?: string;
  maxResults?: number;
  onlyUnread?: boolean;
};

export type SummarizeActionParams = {
  kind: "summarize";
  inputFrom: string; // Step name to get input from
  maxItems?: number;
  format?: "brief" | "detailed";
};

export type ConditionalActionParams = {
  kind: "conditional";
  condition: {
    kind: string;
    [key: string]: unknown;
  };
  thenAction: RoutineStepAction;
  elseAction?: RoutineStepAction;
};

// ============================================================================
// Routine Events
// ============================================================================

export type RoutineEventType =
  | "routine:started"
  | "routine:completed"
  | "routine:failed"
  | "routine:step_completed"
  | "routine:step_failed";

export type RoutineEvent = {
  type: RoutineEventType;
  routineId: string;
  executionId: string;
  routineName: string;
  timestamp: Date;
  stepName?: string;
  status?: RoutineExecutionStatus;
  error?: string;
  output?: unknown;
};

export type RoutineEventHandler = (event: RoutineEvent) => void | Promise<void>;
