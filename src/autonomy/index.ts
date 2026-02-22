/**
 * Autonomy Module
 *
 * Provides autonomous operation capabilities for the opnamt agent system.
 * Includes task scheduling, event triggers, routines, notifications, and safety controls.
 */

// ============================================================================
// Core Types
// ============================================================================

export * from "./task-types.js";

// ============================================================================
// Task Queue & Store
// ============================================================================

export { TaskStore, getTaskStore, resetTaskStore } from "./task-store.js";

export {
  TaskQueue,
  getTaskQueue,
  resetTaskQueue,
  DEFAULT_TASK_QUEUE_CONFIG,
} from "./task-queue.js";

// ============================================================================
// Trigger System
// ============================================================================

export {
  // Types
  type TriggerEvent,
  type TriggerEventHandler,
  type TriggerManagerConfig,
  type TriggerManagerStatus,
  type CalendarTriggerConfig,
  type EmailTriggerConfig,
  type LocationTriggerConfig,
  type TimeTriggerConfig,
  type GeofenceConfig,
  // Managers
  TriggerManager,
  TimeTriggerManager,
  CalendarTriggerManager,
  EmailTriggerManager,
  LocationTriggerManager,
  // Utilities
  getTriggerManager,
  resetTriggerManager,
  DEFAULT_TRIGGER_MANAGER_CONFIG,
  COMMON_GEOFENCES,
  type LocationUpdate,
  type CalendarApiProvider,
  type EmailApiProvider,
} from "./triggers/index.js";

// ============================================================================
// Routine System
// ============================================================================

export {
  // Types
  type RoutineDefinition,
  type RoutineExecution,
  type RoutineStep,
  type RoutineTrigger,
  type RoutineManagerConfig,
  type RoutineManagerStatus,
  type ActionExecutor,
  type ActionExecutionContext,
  type ActionResult,
  type RoutineEvent,
  type RoutineEventHandler,
  // Store & Manager
  RoutineStore,
  RoutineManager,
  getRoutineStore,
  getRoutineManager,
  resetRoutineStore,
  resetRoutineManager,
  registerAction,
  getRegisteredActions,
  // Built-in Routines
  createMorningRoutine,
  createEveningRoutine,
  createMeetingPrepRoutine,
  createMeetingReminderRoutine,
  MORNING_ROUTINE,
  EVENING_ROUTINE,
  MEETING_PREP_ROUTINE,
  MEETING_REMINDER_ROUTINE,
  BUILT_IN_ROUTINES,
  getBuiltInRoutine,
  getAllBuiltInRoutines,
  getBuiltInRoutineIds,
  createBuiltInRoutines,
  type BuiltInRoutineId,
} from "./routines/index.js";

// ============================================================================
// Notification System
// ============================================================================

export {
  NotificationManager,
  getNotificationManager,
  resetNotificationManager,
  DEFAULT_NOTIFICATION_CONFIG,
  type NotificationConfig,
  type NotificationRequest,
  type NotificationResult,
  type NotificationCategory,
  type NotificationPriority,
  type NotificationSender,
} from "./notifications/notification-manager.js";

// ============================================================================
// Safety & Authorization
// ============================================================================

export {
  checkAuthorization,
  createPreAuthPolicy,
  mergePreAuthPolicies,
  isActionPreAuthorized,
  requiresApproval,
  DEFAULT_POLICIES,
  AUTONOMY_LEVEL_ORDER,
  type AuthorizationResult,
  type PreAuthorizationPolicy,
} from "./safety/autonomy-levels.js";

export {
  AuditLog,
  getAuditLog,
  resetAuditLog,
  logTaskExecution,
  type AuditEntry,
  type AuditLogConfig,
  type AuditQueryOptions,
} from "./safety/audit-log.js";

// ============================================================================
// Autonomy Coordinator
// ============================================================================

import { TriggerManager, getTriggerManager } from "./triggers/index.js";
import { RoutineManager, getRoutineManager } from "./routines/index.js";
import { NotificationManager, getNotificationManager } from "./notifications/notification-manager.js";
import { TaskQueue, getTaskQueue } from "./task-queue.js";
import { AuditLog, getAuditLog } from "./safety/audit-log.js";
import type { AutonomyConfig } from "../config/types.autonomy.js";

/**
 * Autonomy Coordinator
 *
 * Orchestrates all autonomy components and provides a unified interface.
 */
export class AutonomyCoordinator {
  private triggerManager: TriggerManager | null = null;
  private routineManager: RoutineManager | null = null;
  private notificationManager: NotificationManager | null = null;
  private taskQueue: TaskQueue | null = null;
  private auditLog: AuditLog | null = null;
  private config: AutonomyConfig;
  private initialized = false;
  private running = false;

  constructor(config: AutonomyConfig = {}) {
    this.config = config;
  }

  /**
   * Initialize all autonomy components
   */
  async init(): Promise<void> {
    if (this.initialized) return;

    // Initialize components based on config
    if (this.config.triggers?.enabled !== false) {
      this.triggerManager = getTriggerManager(this.config.triggers);
    }

    if (this.config.routines?.enabled !== false) {
      this.routineManager = await getRoutineManager();
    }

    if (this.config.notifications?.enabled !== false) {
      this.notificationManager = getNotificationManager(this.config.notifications);
    }

    this.taskQueue = await getTaskQueue();

    if (this.config.safety?.auditLog !== false) {
      this.auditLog = await getAuditLog({
        logPath: this.config.safety?.auditLogPath,
      });
    }

    // Wire up event handlers
    this.setupEventHandlers();

    this.initialized = true;
  }

  private setupEventHandlers(): void {
    // Connect triggers to routines
    if (this.triggerManager && this.routineManager) {
      this.triggerManager.onEvent(async (event) => {
        await this.routineManager?.handleTriggerEvent(event);
      });
    }

    // Connect routine events to notifications
    if (this.routineManager && this.notificationManager) {
      this.routineManager.onEvent(async (event) => {
        if (event.type === "routine:completed" || event.type === "routine:failed") {
          // Only notify for important events
          const routine = this.routineManager?.getRoutine(event.routineId);
          if (routine?.notifyOnComplete) {
            await this.notificationManager?.notify(
              "routine_complete",
              `Routine "${event.routineName}" ${event.status}`,
              { routineId: event.routineId },
            );
          }
        }
      });
    }
  }

  /**
   * Start all autonomy components
   */
  async start(): Promise<void> {
    if (this.running) return;
    if (!this.initialized) {
      await this.init();
    }

    if (!this.config.enabled) {
      return;
    }

    this.triggerManager?.start();
    await this.routineManager?.start();
    this.taskQueue?.start();

    this.running = true;
  }

  /**
   * Stop all autonomy components
   */
  stop(): void {
    this.triggerManager?.stop();
    this.routineManager?.stop();
    this.taskQueue?.stop();
    this.running = false;
  }

  /**
   * Get the current status of all components
   */
  getStatus(): {
    initialized: boolean;
    running: boolean;
    triggers: ReturnType<TriggerManager["getStatus"]> | null;
    routines: ReturnType<RoutineManager["getStatus"]> | null;
    notifications: ReturnType<NotificationManager["getStatus"]> | null;
    taskQueue: ReturnType<TaskQueue["getStatus"]> | null;
  } {
    return {
      initialized: this.initialized,
      running: this.running,
      triggers: this.triggerManager?.getStatus() ?? null,
      routines: this.routineManager?.getStatus() ?? null,
      notifications: this.notificationManager?.getStatus() ?? null,
      taskQueue: this.taskQueue?.getStatus() ?? null,
    };
  }

  // Component accessors
  getTriggerManager(): TriggerManager | null {
    return this.triggerManager;
  }

  getRoutineManager(): RoutineManager | null {
    return this.routineManager;
  }

  getNotificationManager(): NotificationManager | null {
    return this.notificationManager;
  }

  getTaskQueue(): TaskQueue | null {
    return this.taskQueue;
  }

  getAuditLog(): AuditLog | null {
    return this.auditLog;
  }
}

// ============================================================================
// Global Instance
// ============================================================================

let globalCoordinator: AutonomyCoordinator | null = null;

/**
 * Get or create the global autonomy coordinator
 */
export async function getAutonomyCoordinator(
  config?: AutonomyConfig,
): Promise<AutonomyCoordinator> {
  if (!globalCoordinator) {
    globalCoordinator = new AutonomyCoordinator(config);
    await globalCoordinator.init();
  }
  return globalCoordinator;
}

/**
 * Reset the global coordinator (for testing)
 */
export function resetAutonomyCoordinator(): void {
  if (globalCoordinator) {
    globalCoordinator.stop();
  }
  globalCoordinator = null;
}
