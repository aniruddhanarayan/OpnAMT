/**
 * Routine Manager
 *
 * Orchestrates routine execution, scheduling, and lifecycle management.
 */

import { randomUUID } from "node:crypto";
import type {
  RoutineDefinition,
  RoutineExecution,
  RoutineExecutionStatus,
  RoutineStep,
  StepExecutionResult,
  RoutineManagerConfig,
  RoutineManagerStatus,
  ActionExecutor,
  ActionExecutionContext,
  ActionResult,
  RoutineEvent,
  RoutineEventHandler,
} from "./routine-types.js";
import { RoutineStore, getRoutineStore } from "./routine-store.js";
import type { TriggerEvent } from "../triggers/trigger-types.js";

// ============================================================================
// Default Configuration
// ============================================================================

export const DEFAULT_ROUTINE_MANAGER_CONFIG: RoutineManagerConfig = {
  enabled: true,
  maxConcurrent: 3,
  defaultTimeoutMs: 300000, // 5 minutes
};

// ============================================================================
// Action Registry
// ============================================================================

const actionRegistry = new Map<string, ActionExecutor>();

/**
 * Register a custom action executor
 */
export function registerAction(kind: string, executor: ActionExecutor): void {
  actionRegistry.set(kind, executor);
}

/**
 * Get registered action kinds
 */
export function getRegisteredActions(): string[] {
  return Array.from(actionRegistry.keys());
}

// ============================================================================
// Built-in Actions
// ============================================================================

// Placeholder/no-op action for testing
registerAction("noop", async () => ({ success: true, output: "noop" }));

// Log action
registerAction("log", async (params) => {
  console.log("[Routine Log]", params.message ?? params);
  return { success: true, output: { logged: params.message } };
});

// Wait action
registerAction("wait", async (params) => {
  const ms = (params.ms as number) ?? 1000;
  await new Promise((resolve) => setTimeout(resolve, ms));
  return { success: true, output: { waitedMs: ms } };
});

// ============================================================================
// Routine Manager Implementation
// ============================================================================

export class RoutineManager {
  private config: RoutineManagerConfig;
  private store: RoutineStore | null = null;
  private running = false;
  private activeExecutions: Map<string, RoutineExecution> = new Map();
  private eventHandlers: RoutineEventHandler[] = [];
  private totalExecutions = 0;
  private lastExecutionAt?: Date;

  // For scheduled routines
  private scheduledIntervals: Map<string, ReturnType<typeof setInterval>> = new Map();

  constructor(config: Partial<RoutineManagerConfig> = {}) {
    this.config = { ...DEFAULT_ROUTINE_MANAGER_CONFIG, ...config };
  }

  // --------------------------------------------------------------------------
  // Lifecycle
  // --------------------------------------------------------------------------

  /**
   * Initialize the routine manager
   */
  async init(): Promise<void> {
    this.store = await getRoutineStore(this.config.storePath);
  }

  /**
   * Start the routine manager and schedule enabled routines
   */
  async start(): Promise<void> {
    if (this.running) return;

    if (!this.store) {
      await this.init();
    }

    this.running = true;

    // Schedule all enabled routines
    const routines = this.store!.listEnabledRoutines();
    for (const routine of routines) {
      this.scheduleRoutine(routine);
    }
  }

  /**
   * Stop the routine manager
   */
  stop(): void {
    this.running = false;

    // Clear all scheduled intervals
    for (const interval of this.scheduledIntervals.values()) {
      clearInterval(interval);
    }
    this.scheduledIntervals.clear();
  }

  // --------------------------------------------------------------------------
  // Routine Scheduling
  // --------------------------------------------------------------------------

  private scheduleRoutine(routine: RoutineDefinition): void {
    // Clear existing schedule if any
    const existingInterval = this.scheduledIntervals.get(routine.id);
    if (existingInterval) {
      clearInterval(existingInterval);
    }

    if (!routine.enabled) return;

    switch (routine.trigger.kind) {
      case "time":
        this.scheduleTimeRoutine(routine);
        break;
      case "cron":
        // For now, use simple interval approximation
        // Full cron support would require a cron parser
        this.scheduleCronRoutine(routine);
        break;
      case "event":
        // Event-triggered routines are handled externally
        break;
      case "manual":
        // Manual routines are not scheduled
        break;
    }
  }

  private scheduleTimeRoutine(routine: RoutineDefinition): void {
    const { hour, minute } = routine.trigger;
    if (hour === undefined) return;

    // Check every minute if it's time to run
    const interval = setInterval(() => {
      const now = new Date();
      const currentHour = now.getHours();
      const currentMinute = now.getMinutes();

      if (
        currentHour === hour &&
        currentMinute === (minute ?? 0) &&
        // Only run once per minute window
        !this.hasRunRecently(routine.id, 60000)
      ) {
        this.executeRoutine(routine.id, "scheduled:time").catch(console.error);
      }
    }, 60000);

    this.scheduledIntervals.set(routine.id, interval);
  }

  private scheduleCronRoutine(routine: RoutineDefinition): void {
    // Simplified: just use an hourly check for demo purposes
    // Real implementation would parse cron expression
    const interval = setInterval(() => {
      if (!this.hasRunRecently(routine.id, 3600000)) {
        this.executeRoutine(routine.id, "scheduled:cron").catch(console.error);
      }
    }, 3600000);

    this.scheduledIntervals.set(routine.id, interval);
  }

  private hasRunRecently(routineId: string, withinMs: number): boolean {
    if (!this.store) return false;

    const history = this.store.getRoutineHistory(routineId, 1);
    if (history.length === 0) return false;

    const lastRun = history[0].startedAt;
    return Date.now() - lastRun.getTime() < withinMs;
  }

  // --------------------------------------------------------------------------
  // Routine Execution
  // --------------------------------------------------------------------------

  /**
   * Execute a routine by ID
   */
  async executeRoutine(
    routineId: string,
    triggeredBy: string,
  ): Promise<RoutineExecution | null> {
    if (!this.store) {
      throw new Error("Routine manager not initialized");
    }

    const routine = this.store.getRoutine(routineId);
    if (!routine) {
      throw new Error(`Routine not found: ${routineId}`);
    }

    return this.executeRoutineDefinition(routine, triggeredBy);
  }

  /**
   * Execute a routine definition directly
   */
  async executeRoutineDefinition(
    routine: RoutineDefinition,
    triggeredBy: string,
  ): Promise<RoutineExecution> {
    // Check concurrent execution limit
    if (this.activeExecutions.size >= this.config.maxConcurrent) {
      throw new Error(
        `Max concurrent executions (${this.config.maxConcurrent}) reached`,
      );
    }

    const executionId = randomUUID();
    const execution: RoutineExecution = {
      id: executionId,
      routineId: routine.id,
      status: "pending",
      startedAt: new Date(),
      stepResults: [],
      triggeredBy,
    };

    this.activeExecutions.set(executionId, execution);
    this.totalExecutions++;
    this.lastExecutionAt = execution.startedAt;

    try {
      // Update status to running
      execution.status = "running";
      await this.emitEvent({
        type: "routine:started",
        routineId: routine.id,
        executionId,
        routineName: routine.name,
        timestamp: new Date(),
      });

      // Execute each step
      const previousResults = new Map<string, unknown>();
      let aborted = false;

      for (const step of routine.steps) {
        if (aborted) {
          execution.stepResults.push({
            stepName: step.name,
            status: "skipped",
            startedAt: new Date(),
          });
          continue;
        }

        const stepResult = await this.executeStep(
          step,
          {
            routineId: routine.id,
            executionId,
            stepName: step.name,
            previousResults,
          },
          step.timeoutMs ?? this.config.defaultTimeoutMs,
        );

        execution.stepResults.push(stepResult);
        previousResults.set(step.name, stepResult.output);

        // Handle step failure
        if (stepResult.status === "failed") {
          await this.emitEvent({
            type: "routine:step_failed",
            routineId: routine.id,
            executionId,
            routineName: routine.name,
            stepName: step.name,
            timestamp: new Date(),
            error: stepResult.error,
          });

          switch (step.onFailure ?? "continue") {
            case "abort":
              aborted = true;
              execution.status = "aborted";
              execution.error = `Aborted at step: ${step.name}`;
              break;
            case "skip_remaining":
              aborted = true;
              break;
            case "continue":
            default:
              break;
          }
        } else {
          await this.emitEvent({
            type: "routine:step_completed",
            routineId: routine.id,
            executionId,
            routineName: routine.name,
            stepName: step.name,
            timestamp: new Date(),
            output: stepResult.output,
          });
        }
      }

      // Set final status
      if (execution.status === "running") {
        const hasFailures = execution.stepResults.some((r) => r.status === "failed");
        execution.status = hasFailures ? "failed" : "completed";
      }

      execution.completedAt = new Date();
      execution.durationMs = execution.completedAt.getTime() - execution.startedAt.getTime();

      await this.emitEvent({
        type: execution.status === "completed" ? "routine:completed" : "routine:failed",
        routineId: routine.id,
        executionId,
        routineName: routine.name,
        timestamp: execution.completedAt,
        status: execution.status,
        error: execution.error,
      });
    } catch (err) {
      execution.status = "failed";
      execution.error = String(err);
      execution.completedAt = new Date();
      execution.durationMs = execution.completedAt.getTime() - execution.startedAt.getTime();

      await this.emitEvent({
        type: "routine:failed",
        routineId: routine.id,
        executionId,
        routineName: routine.name,
        timestamp: execution.completedAt,
        error: execution.error,
      });
    } finally {
      this.activeExecutions.delete(executionId);

      // Record execution in store
      if (this.store) {
        await this.store.recordExecution(execution);
      }
    }

    return execution;
  }

  private async executeStep(
    step: RoutineStep,
    context: ActionExecutionContext,
    timeoutMs: number,
  ): Promise<StepExecutionResult> {
    const startedAt = new Date();
    const result: StepExecutionResult = {
      stepName: step.name,
      status: "success",
      startedAt,
    };

    try {
      // Check condition if present
      if (step.condition) {
        const conditionMet = await this.evaluateCondition(step.condition, context);
        if (!conditionMet) {
          result.status = "skipped";
          result.completedAt = new Date();
          result.durationMs = result.completedAt.getTime() - startedAt.getTime();
          return result;
        }
      }

      // Get action executor
      const executor = actionRegistry.get(step.action.kind);
      if (!executor) {
        throw new Error(`Unknown action kind: ${step.action.kind}`);
      }

      // Execute with timeout
      const actionResult = await Promise.race([
        executor(step.action, context),
        new Promise<ActionResult>((_, reject) =>
          setTimeout(() => reject(new Error("Step timed out")), timeoutMs),
        ),
      ]);

      if (!actionResult.success) {
        result.status = "failed";
        result.error = actionResult.error;
      }
      result.output = actionResult.output;
    } catch (err) {
      result.status = err instanceof Error && err.message === "Step timed out" ? "timed_out" : "failed";
      result.error = String(err);
    }

    result.completedAt = new Date();
    result.durationMs = result.completedAt.getTime() - startedAt.getTime();
    return result;
  }

  private async evaluateCondition(
    condition: { kind: string; [key: string]: unknown },
    _context: ActionExecutionContext,
  ): Promise<boolean> {
    // Simple condition evaluation
    switch (condition.kind) {
      case "always":
        return true;
      case "never":
        return false;
      case "weekday": {
        const day = new Date().getDay();
        return day >= 1 && day <= 5;
      }
      case "weekend": {
        const day = new Date().getDay();
        return day === 0 || day === 6;
      }
      case "time_range": {
        const now = new Date();
        const hour = now.getHours();
        const startHour = (condition.startHour as number) ?? 0;
        const endHour = (condition.endHour as number) ?? 24;
        return hour >= startHour && hour < endHour;
      }
      default:
        return true;
    }
  }

  // --------------------------------------------------------------------------
  // Event Handling
  // --------------------------------------------------------------------------

  /**
   * Handle a trigger event (from trigger system)
   */
  async handleTriggerEvent(event: TriggerEvent): Promise<void> {
    if (!this.store) return;

    // Find routines triggered by this event type
    const routines = this.store.listEnabledRoutines().filter((r) => {
      if (r.trigger.kind !== "event") return false;
      return r.trigger.eventType === event.type;
    });

    for (const routine of routines) {
      try {
        await this.executeRoutineDefinition(routine, `event:${event.type}`);
      } catch (err) {
        console.error(`Failed to execute routine ${routine.id}:`, err);
      }
    }
  }

  /**
   * Register an event handler
   */
  onEvent(handler: RoutineEventHandler): () => void {
    this.eventHandlers.push(handler);
    return () => {
      const index = this.eventHandlers.indexOf(handler);
      if (index >= 0) {
        this.eventHandlers.splice(index, 1);
      }
    };
  }

  private async emitEvent(event: RoutineEvent): Promise<void> {
    for (const handler of this.eventHandlers) {
      try {
        await handler(event);
      } catch (err) {
        console.error("Error in routine event handler:", err);
      }
    }
  }

  // --------------------------------------------------------------------------
  // Routine Management
  // --------------------------------------------------------------------------

  /**
   * Create a new routine
   */
  async createRoutine(routine: RoutineDefinition): Promise<void> {
    if (!this.store) {
      throw new Error("Routine manager not initialized");
    }

    await this.store.saveRoutine(routine);

    if (this.running && routine.enabled) {
      this.scheduleRoutine(routine);
    }
  }

  /**
   * Update a routine
   */
  async updateRoutine(routine: RoutineDefinition): Promise<void> {
    if (!this.store) {
      throw new Error("Routine manager not initialized");
    }

    await this.store.saveRoutine(routine);

    // Reschedule if running
    if (this.running) {
      const existingInterval = this.scheduledIntervals.get(routine.id);
      if (existingInterval) {
        clearInterval(existingInterval);
        this.scheduledIntervals.delete(routine.id);
      }

      if (routine.enabled) {
        this.scheduleRoutine(routine);
      }
    }
  }

  /**
   * Delete a routine
   */
  async deleteRoutine(routineId: string): Promise<boolean> {
    if (!this.store) {
      throw new Error("Routine manager not initialized");
    }

    // Clear schedule
    const interval = this.scheduledIntervals.get(routineId);
    if (interval) {
      clearInterval(interval);
      this.scheduledIntervals.delete(routineId);
    }

    return this.store.deleteRoutine(routineId);
  }

  /**
   * Get a routine by ID
   */
  getRoutine(routineId: string): RoutineDefinition | undefined {
    return this.store?.getRoutine(routineId);
  }

  /**
   * List all routines
   */
  listRoutines(): RoutineDefinition[] {
    return this.store?.listRoutines() ?? [];
  }

  // --------------------------------------------------------------------------
  // Status
  // --------------------------------------------------------------------------

  getStatus(): RoutineManagerStatus {
    return {
      running: this.running,
      routineCount: this.store?.listRoutines().length ?? 0,
      enabledCount: this.store?.listEnabledRoutines().length ?? 0,
      activeExecutions: this.activeExecutions.size,
      totalExecutions: this.totalExecutions,
      lastExecutionAt: this.lastExecutionAt,
    };
  }

  getActiveExecutions(): RoutineExecution[] {
    return Array.from(this.activeExecutions.values());
  }

  getExecutionHistory(limit = 20): RoutineExecution[] {
    return this.store?.getRecentExecutions(limit) ?? [];
  }
}

// ============================================================================
// Singleton Instance
// ============================================================================

let globalManager: RoutineManager | null = null;

/**
 * Get or create the global routine manager
 */
export async function getRoutineManager(
  config?: Partial<RoutineManagerConfig>,
): Promise<RoutineManager> {
  if (!globalManager) {
    globalManager = new RoutineManager(config);
    await globalManager.init();
  }
  return globalManager;
}

/**
 * Reset the global manager (for testing)
 */
export function resetRoutineManager(): void {
  if (globalManager) {
    globalManager.stop();
  }
  globalManager = null;
}
