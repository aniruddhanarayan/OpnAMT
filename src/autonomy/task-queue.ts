/**
 * Task Queue
 *
 * Priority-based autonomous task scheduling and execution.
 */

import type { AutonomousTask, TaskPriority, ActionCategory } from "./task-types.js";
import { TaskStore, getTaskStore } from "./task-store.js";
import { checkAuthorization, type AuthorizationResult } from "./safety/autonomy-levels.js";
import { logTaskExecution, getAuditLog } from "./safety/audit-log.js";

// ============================================================================
// Configuration
// ============================================================================

export type TaskQueueConfig = {
  /** Maximum concurrent task executions */
  maxConcurrent: number;
  /** Default timeout for tasks (ms) */
  defaultTimeoutMs: number;
  /** Check interval for due tasks (ms) */
  checkIntervalMs: number;
  /** Global autonomy level */
  autonomyLevel: string;
  /** Store path */
  storePath?: string;
};

export const DEFAULT_TASK_QUEUE_CONFIG: TaskQueueConfig = {
  maxConcurrent: 5,
  defaultTimeoutMs: 300000, // 5 minutes
  checkIntervalMs: 10000, // 10 seconds
  autonomyLevel: "limited",
};

// ============================================================================
// Task Executor Interface
// ============================================================================

export type TaskExecutor = (
  task: AutonomousTask,
  context: TaskExecutionContext,
) => Promise<TaskExecutionResult>;

export type TaskExecutionContext = {
  queueId: string;
  attemptNumber: number;
  startedAt: Date;
  timeoutMs: number;
};

export type TaskExecutionResult = {
  success: boolean;
  output?: unknown;
  error?: string;
  shouldRetry?: boolean;
};

// ============================================================================
// Task Queue Implementation
// ============================================================================

export class TaskQueue {
  private config: TaskQueueConfig;
  private store: TaskStore | null = null;
  private running = false;
  private checkInterval: ReturnType<typeof setInterval> | null = null;
  private activeExecutions: Map<string, { task: AutonomousTask; startedAt: Date }> = new Map();
  private executors: Map<string, TaskExecutor> = new Map();
  private totalExecuted = 0;
  private totalFailed = 0;

  constructor(config: Partial<TaskQueueConfig> = {}) {
    this.config = { ...DEFAULT_TASK_QUEUE_CONFIG, ...config };
  }

  // --------------------------------------------------------------------------
  // Lifecycle
  // --------------------------------------------------------------------------

  /**
   * Initialize the task queue
   */
  async init(): Promise<void> {
    this.store = await getTaskStore(this.config.storePath);
  }

  /**
   * Start processing tasks
   */
  start(): void {
    if (this.running) return;

    this.running = true;

    // Start checking for due tasks
    this.checkInterval = setInterval(() => {
      this.processDueTasks().catch(console.error);
    }, this.config.checkIntervalMs);

    // Process immediately
    this.processDueTasks().catch(console.error);
  }

  /**
   * Stop processing tasks
   */
  stop(): void {
    this.running = false;

    if (this.checkInterval) {
      clearInterval(this.checkInterval);
      this.checkInterval = null;
    }
  }

  // --------------------------------------------------------------------------
  // Task Processing
  // --------------------------------------------------------------------------

  private async processDueTasks(): Promise<void> {
    if (!this.store || !this.running) return;

    // Check concurrent limit
    if (this.activeExecutions.size >= this.config.maxConcurrent) {
      return;
    }

    // Get due tasks
    const dueTasks = await this.store.getDueTasks();
    const availableSlots = this.config.maxConcurrent - this.activeExecutions.size;
    const tasksToProcess = dueTasks.slice(0, availableSlots);

    for (const task of tasksToProcess) {
      // Skip if already executing
      if (this.activeExecutions.has(task.id)) {
        continue;
      }

      // Execute task
      this.executeTask(task).catch(console.error);
    }
  }

  private async executeTask(task: AutonomousTask): Promise<void> {
    if (!this.store) return;

    const startedAt = new Date();
    this.activeExecutions.set(task.id, { task, startedAt });

    try {
      // Check authorization
      const authResult = checkAuthorization(
        task,
        this.config.autonomyLevel as any,
      );

      if (!authResult.allowed) {
        // Log denied execution
        await logTaskExecution({
          taskId: task.id,
          taskName: task.name,
          category: task.action.category,
          action: task.action.kind,
          autonomyLevel: task.autonomyLevel,
          outcome: "denied",
          reason: authResult.reason,
        });

        // Update task status
        await this.store.updateTask(task.id, {
          status: "blocked",
          lastRun: startedAt,
          error: authResult.reason,
        });

        return;
      }

      // Find executor
      const executor = this.executors.get(task.action.kind);
      if (!executor) {
        throw new Error(`No executor registered for action: ${task.action.kind}`);
      }

      // Update status to running
      await this.store.updateTask(task.id, {
        status: "running",
        lastRun: startedAt,
      });

      // Execute with timeout
      const context: TaskExecutionContext = {
        queueId: `queue-${Date.now()}`,
        attemptNumber: (task.retryCount ?? 0) + 1,
        startedAt,
        timeoutMs: this.config.defaultTimeoutMs,
      };

      const result = await Promise.race([
        executor(task, context),
        new Promise<TaskExecutionResult>((_, reject) =>
          setTimeout(() => reject(new Error("Task timed out")), context.timeoutMs),
        ),
      ]);

      // Handle result
      if (result.success) {
        this.totalExecuted++;

        await logTaskExecution({
          taskId: task.id,
          taskName: task.name,
          category: task.action.category,
          action: task.action.kind,
          autonomyLevel: task.autonomyLevel,
          outcome: "success",
          durationMs: Date.now() - startedAt.getTime(),
          details: { output: result.output },
        });

        // Calculate next run time
        const nextRun = this.calculateNextRun(task);

        await this.store.updateTask(task.id, {
          status: nextRun ? "pending" : "completed",
          lastRun: startedAt,
          nextRun,
          retryCount: 0,
          error: undefined,
        });
      } else {
        this.totalFailed++;

        const shouldRetry = result.shouldRetry !== false && (task.retryCount ?? 0) < 3;

        await logTaskExecution({
          taskId: task.id,
          taskName: task.name,
          category: task.action.category,
          action: task.action.kind,
          autonomyLevel: task.autonomyLevel,
          outcome: "failed",
          error: result.error,
          durationMs: Date.now() - startedAt.getTime(),
        });

        if (shouldRetry) {
          // Schedule retry with exponential backoff
          const retryDelay = Math.pow(2, task.retryCount ?? 0) * 60000; // 1, 2, 4 minutes
          await this.store.updateTask(task.id, {
            status: "pending",
            lastRun: startedAt,
            nextRun: new Date(Date.now() + retryDelay),
            retryCount: (task.retryCount ?? 0) + 1,
            error: result.error,
          });
        } else {
          await this.store.updateTask(task.id, {
            status: "failed",
            lastRun: startedAt,
            error: result.error,
          });
        }
      }
    } catch (err) {
      this.totalFailed++;

      await logTaskExecution({
        taskId: task.id,
        taskName: task.name,
        category: task.action.category,
        action: task.action.kind,
        autonomyLevel: task.autonomyLevel,
        outcome: "failed",
        error: String(err),
      });

      await this.store?.updateTask(task.id, {
        status: "failed",
        lastRun: startedAt,
        error: String(err),
      });
    } finally {
      this.activeExecutions.delete(task.id);
    }
  }

  private calculateNextRun(task: AutonomousTask): Date | undefined {
    const trigger = task.trigger;

    switch (trigger.kind) {
      case "interval":
        return new Date(Date.now() + (trigger.intervalMs ?? 3600000));

      case "cron":
        // For cron, we'd need a cron parser
        // For now, just schedule 1 day later as placeholder
        return new Date(Date.now() + 86400000);

      case "time":
      case "event":
      case "condition":
      case "routine":
        // One-shot or externally triggered
        return undefined;

      default:
        return undefined;
    }
  }

  // --------------------------------------------------------------------------
  // Task Management
  // --------------------------------------------------------------------------

  /**
   * Add a task to the queue
   */
  async addTask(task: Omit<AutonomousTask, "id" | "createdAt" | "status">): Promise<string> {
    if (!this.store) {
      throw new Error("Task queue not initialized");
    }

    return this.store.createTask(task);
  }

  /**
   * Remove a task from the queue
   */
  async removeTask(taskId: string): Promise<boolean> {
    if (!this.store) {
      throw new Error("Task queue not initialized");
    }

    // Cancel if running
    this.activeExecutions.delete(taskId);

    return this.store.deleteTask(taskId);
  }

  /**
   * Get a task by ID
   */
  getTask(taskId: string): AutonomousTask | undefined {
    return this.store?.getTask(taskId);
  }

  /**
   * List all tasks
   */
  listTasks(): AutonomousTask[] {
    return this.store?.listTasks() ?? [];
  }

  // --------------------------------------------------------------------------
  // Executor Registration
  // --------------------------------------------------------------------------

  /**
   * Register a task executor for an action kind
   */
  registerExecutor(actionKind: string, executor: TaskExecutor): void {
    this.executors.set(actionKind, executor);
  }

  /**
   * Unregister a task executor
   */
  unregisterExecutor(actionKind: string): void {
    this.executors.delete(actionKind);
  }

  // --------------------------------------------------------------------------
  // Status
  // --------------------------------------------------------------------------

  /**
   * Get queue status
   */
  getStatus(): {
    running: boolean;
    totalTasks: number;
    pendingTasks: number;
    activeTasks: number;
    totalExecuted: number;
    totalFailed: number;
    registeredExecutors: string[];
  } {
    const allTasks = this.store?.listTasks() ?? [];
    const pendingTasks = allTasks.filter((t) => t.status === "pending").length;

    return {
      running: this.running,
      totalTasks: allTasks.length,
      pendingTasks,
      activeTasks: this.activeExecutions.size,
      totalExecuted: this.totalExecuted,
      totalFailed: this.totalFailed,
      registeredExecutors: Array.from(this.executors.keys()),
    };
  }

  /**
   * Get active executions
   */
  getActiveExecutions(): Array<{ taskId: string; taskName: string; startedAt: Date }> {
    return Array.from(this.activeExecutions.entries()).map(([id, { task, startedAt }]) => ({
      taskId: id,
      taskName: task.name,
      startedAt,
    }));
  }
}

// ============================================================================
// Singleton Instance
// ============================================================================

let globalQueue: TaskQueue | null = null;

/**
 * Get or create the global task queue
 */
export async function getTaskQueue(config?: Partial<TaskQueueConfig>): Promise<TaskQueue> {
  if (!globalQueue) {
    globalQueue = new TaskQueue(config);
    await globalQueue.init();
  }
  return globalQueue;
}

/**
 * Reset the global queue (for testing)
 */
export function resetTaskQueue(): void {
  if (globalQueue) {
    globalQueue.stop();
  }
  globalQueue = null;
}
