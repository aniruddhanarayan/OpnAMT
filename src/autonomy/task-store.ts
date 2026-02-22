/**
 * Persistent Task Store
 *
 * Manages storage and retrieval of autonomous tasks in a JSON file.
 */

import fs from "node:fs/promises";
import path from "node:path";
import type {
  AutonomousTask,
  AutonomousTaskCreate,
  AutonomousTaskUpdate,
  AutonomousTaskState,
} from "./task-types.js";

// ============================================================================
// Store State
// ============================================================================

export type TaskStoreData = {
  version: number;
  tasks: Record<string, AutonomousTask>;
  updatedAt: number;
};

const STORE_VERSION = 1;

let storePath: string = "";
let storeData: TaskStoreData | null = null;
let storeDirty = false;
let saveTimeout: ReturnType<typeof setTimeout> | null = null;

// ============================================================================
// Initialization
// ============================================================================

/**
 * Initialize the task store with a file path.
 */
export async function initTaskStore(filePath: string): Promise<void> {
  storePath = filePath;
  await loadStore();
}

/**
 * Load the store from disk.
 */
async function loadStore(): Promise<void> {
  try {
    const content = await fs.readFile(storePath, "utf-8");
    storeData = JSON.parse(content) as TaskStoreData;

    // Migrate if needed
    if (storeData.version < STORE_VERSION) {
      migrateStore(storeData);
    }
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === "ENOENT") {
      // File doesn't exist, create empty store
      storeData = {
        version: STORE_VERSION,
        tasks: {},
        updatedAt: Date.now(),
      };
      await saveStoreNow();
    } else {
      throw err;
    }
  }
}

/**
 * Migrate store from older versions.
 */
function migrateStore(data: TaskStoreData): void {
  // Future migrations can be added here
  data.version = STORE_VERSION;
  storeDirty = true;
}

/**
 * Save the store to disk immediately.
 */
async function saveStoreNow(): Promise<void> {
  if (!storeData || !storePath) return;

  storeData.updatedAt = Date.now();
  const dir = path.dirname(storePath);
  await fs.mkdir(dir, { recursive: true });
  await fs.writeFile(storePath, JSON.stringify(storeData, null, 2), "utf-8");
  storeDirty = false;
}

/**
 * Schedule a debounced save.
 */
function scheduleSave(): void {
  storeDirty = true;
  if (saveTimeout) {
    clearTimeout(saveTimeout);
  }
  saveTimeout = setTimeout(() => {
    saveStoreNow().catch(console.error);
    saveTimeout = null;
  }, 1000);
}

/**
 * Force save immediately (for shutdown).
 */
export async function flushTaskStore(): Promise<void> {
  if (saveTimeout) {
    clearTimeout(saveTimeout);
    saveTimeout = null;
  }
  if (storeDirty) {
    await saveStoreNow();
  }
}

// ============================================================================
// Task CRUD Operations
// ============================================================================

/**
 * Generate a unique task ID.
 */
function generateTaskId(): string {
  const timestamp = Date.now().toString(36);
  const random = Math.random().toString(36).slice(2, 8);
  return `task_${timestamp}_${random}`;
}

/**
 * Create a new autonomous task.
 */
export function createTask(input: AutonomousTaskCreate): AutonomousTask {
  if (!storeData) {
    throw new Error("Task store not initialized");
  }

  const now = Date.now();
  const task: AutonomousTask = {
    ...input,
    id: generateTaskId(),
    createdAtMs: now,
    updatedAtMs: now,
    state: {
      runCount: 0,
      failureCount: 0,
    },
  };

  storeData.tasks[task.id] = task;
  scheduleSave();

  return task;
}

/**
 * Get a task by ID.
 */
export function getTask(taskId: string): AutonomousTask | null {
  if (!storeData) {
    throw new Error("Task store not initialized");
  }
  return storeData.tasks[taskId] ?? null;
}

/**
 * Update an existing task.
 */
export function updateTask(taskId: string, updates: AutonomousTaskUpdate): AutonomousTask | null {
  if (!storeData) {
    throw new Error("Task store not initialized");
  }

  const task = storeData.tasks[taskId];
  if (!task) {
    return null;
  }

  const updatedTask: AutonomousTask = {
    ...task,
    ...updates,
    id: task.id, // ID cannot be changed
    createdAtMs: task.createdAtMs, // Creation time cannot be changed
    updatedAtMs: Date.now(),
  };

  storeData.tasks[taskId] = updatedTask;
  scheduleSave();

  return updatedTask;
}

/**
 * Update task execution state.
 */
export function updateTaskState(taskId: string, stateUpdates: Partial<AutonomousTaskState>): AutonomousTask | null {
  if (!storeData) {
    throw new Error("Task store not initialized");
  }

  const task = storeData.tasks[taskId];
  if (!task) {
    return null;
  }

  task.state = {
    ...task.state,
    ...stateUpdates,
    runCount: task.state?.runCount ?? 0,
    failureCount: task.state?.failureCount ?? 0,
  };
  task.updatedAtMs = Date.now();

  scheduleSave();

  return task;
}

/**
 * Delete a task.
 */
export function deleteTask(taskId: string): boolean {
  if (!storeData) {
    throw new Error("Task store not initialized");
  }

  if (!storeData.tasks[taskId]) {
    return false;
  }

  delete storeData.tasks[taskId];
  scheduleSave();

  return true;
}

/**
 * List all tasks, optionally filtered.
 */
export function listTasks(filter?: TaskFilter): AutonomousTask[] {
  if (!storeData) {
    throw new Error("Task store not initialized");
  }

  let tasks = Object.values(storeData.tasks);

  if (filter) {
    if (filter.enabled !== undefined) {
      tasks = tasks.filter((t) => t.enabled === filter.enabled);
    }
    if (filter.priority) {
      tasks = tasks.filter((t) => t.priority === filter.priority);
    }
    if (filter.triggerKind) {
      tasks = tasks.filter((t) => t.trigger.kind === filter.triggerKind);
    }
    if (filter.autonomyLevel) {
      tasks = tasks.filter((t) => t.autonomyLevel === filter.autonomyLevel);
    }
    if (filter.actionCategory) {
      tasks = tasks.filter((t) => t.actionCategory === filter.actionCategory);
    }
  }

  return tasks;
}

export type TaskFilter = {
  enabled?: boolean;
  priority?: string;
  triggerKind?: string;
  autonomyLevel?: string;
  actionCategory?: string;
};

/**
 * Get tasks that are due to run.
 */
export function getDueTasks(nowMs: number = Date.now()): AutonomousTask[] {
  if (!storeData) {
    throw new Error("Task store not initialized");
  }

  return Object.values(storeData.tasks).filter((task) => {
    if (!task.enabled) return false;
    if (task.state?.runningAtMs) return false; // Already running

    const nextRunAt = task.state?.nextRunAtMs;
    if (!nextRunAt) return false;

    return nextRunAt <= nowMs;
  });
}

/**
 * Get the next wake time (earliest scheduled task).
 */
export function getNextWakeTime(): number | null {
  if (!storeData) {
    return null;
  }

  let earliest: number | null = null;

  for (const task of Object.values(storeData.tasks)) {
    if (!task.enabled) continue;
    if (task.state?.runningAtMs) continue;

    const nextRunAt = task.state?.nextRunAtMs;
    if (nextRunAt && (earliest === null || nextRunAt < earliest)) {
      earliest = nextRunAt;
    }
  }

  return earliest;
}

/**
 * Get store statistics.
 */
export function getStoreStats(): TaskStoreStats {
  if (!storeData) {
    return {
      totalTasks: 0,
      enabledTasks: 0,
      disabledTasks: 0,
      runningTasks: 0,
      byPriority: {},
      byTriggerKind: {},
      byAutonomyLevel: {},
    };
  }

  const tasks = Object.values(storeData.tasks);
  const stats: TaskStoreStats = {
    totalTasks: tasks.length,
    enabledTasks: tasks.filter((t) => t.enabled).length,
    disabledTasks: tasks.filter((t) => !t.enabled).length,
    runningTasks: tasks.filter((t) => t.state?.runningAtMs).length,
    byPriority: {},
    byTriggerKind: {},
    byAutonomyLevel: {},
  };

  for (const task of tasks) {
    stats.byPriority[task.priority] = (stats.byPriority[task.priority] ?? 0) + 1;
    stats.byTriggerKind[task.trigger.kind] = (stats.byTriggerKind[task.trigger.kind] ?? 0) + 1;
    stats.byAutonomyLevel[task.autonomyLevel] = (stats.byAutonomyLevel[task.autonomyLevel] ?? 0) + 1;
  }

  return stats;
}

export type TaskStoreStats = {
  totalTasks: number;
  enabledTasks: number;
  disabledTasks: number;
  runningTasks: number;
  byPriority: Record<string, number>;
  byTriggerKind: Record<string, number>;
  byAutonomyLevel: Record<string, number>;
};
