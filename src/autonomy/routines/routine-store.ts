/**
 * Routine Store
 *
 * Persistent storage for routine definitions and execution history.
 */

import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { homedir } from "node:os";
import type { RoutineDefinition, RoutineExecution } from "./routine-types.js";

// ============================================================================
// Store Configuration
// ============================================================================

const DEFAULT_STORE_DIR = join(homedir(), ".opnamt", "autonomy", "routines");
const ROUTINES_FILE = "routines.json";
const HISTORY_FILE = "history.json";
const MAX_HISTORY_ENTRIES = 1000;

// ============================================================================
// Routine Store Implementation
// ============================================================================

export class RoutineStore {
  private storeDir: string;
  private routines: Map<string, RoutineDefinition> = new Map();
  private history: RoutineExecution[] = [];
  private loaded = false;

  constructor(storeDir?: string) {
    this.storeDir = storeDir ?? DEFAULT_STORE_DIR;
  }

  // --------------------------------------------------------------------------
  // Initialization
  // --------------------------------------------------------------------------

  /**
   * Initialize store and load data from disk
   */
  async init(): Promise<void> {
    if (this.loaded) return;

    this.ensureStoreDir();
    await this.loadRoutines();
    await this.loadHistory();
    this.loaded = true;
  }

  private ensureStoreDir(): void {
    if (!existsSync(this.storeDir)) {
      mkdirSync(this.storeDir, { recursive: true });
    }
  }

  // --------------------------------------------------------------------------
  // Routine CRUD
  // --------------------------------------------------------------------------

  /**
   * Save a routine definition
   */
  async saveRoutine(routine: RoutineDefinition): Promise<void> {
    this.routines.set(routine.id, routine);
    await this.persistRoutines();
  }

  /**
   * Get a routine by ID
   */
  getRoutine(id: string): RoutineDefinition | undefined {
    return this.routines.get(id);
  }

  /**
   * Delete a routine
   */
  async deleteRoutine(id: string): Promise<boolean> {
    const deleted = this.routines.delete(id);
    if (deleted) {
      await this.persistRoutines();
    }
    return deleted;
  }

  /**
   * List all routines
   */
  listRoutines(): RoutineDefinition[] {
    return Array.from(this.routines.values());
  }

  /**
   * List enabled routines
   */
  listEnabledRoutines(): RoutineDefinition[] {
    return this.listRoutines().filter((r) => r.enabled);
  }

  /**
   * List routines by tag
   */
  listRoutinesByTag(tag: string): RoutineDefinition[] {
    return this.listRoutines().filter((r) => r.tags?.includes(tag));
  }

  /**
   * Enable/disable a routine
   */
  async setRoutineEnabled(id: string, enabled: boolean): Promise<boolean> {
    const routine = this.routines.get(id);
    if (!routine) return false;

    routine.enabled = enabled;
    await this.persistRoutines();
    return true;
  }

  // --------------------------------------------------------------------------
  // Execution History
  // --------------------------------------------------------------------------

  /**
   * Record a routine execution
   */
  async recordExecution(execution: RoutineExecution): Promise<void> {
    this.history.unshift(execution);

    // Trim history if too large
    if (this.history.length > MAX_HISTORY_ENTRIES) {
      this.history = this.history.slice(0, MAX_HISTORY_ENTRIES);
    }

    await this.persistHistory();
  }

  /**
   * Update an existing execution record
   */
  async updateExecution(execution: RoutineExecution): Promise<void> {
    const index = this.history.findIndex((e) => e.id === execution.id);
    if (index >= 0) {
      this.history[index] = execution;
      await this.persistHistory();
    }
  }

  /**
   * Get execution by ID
   */
  getExecution(id: string): RoutineExecution | undefined {
    return this.history.find((e) => e.id === id);
  }

  /**
   * Get execution history for a routine
   */
  getRoutineHistory(routineId: string, limit = 10): RoutineExecution[] {
    return this.history.filter((e) => e.routineId === routineId).slice(0, limit);
  }

  /**
   * Get recent executions
   */
  getRecentExecutions(limit = 20): RoutineExecution[] {
    return this.history.slice(0, limit);
  }

  /**
   * Get failed executions
   */
  getFailedExecutions(limit = 10): RoutineExecution[] {
    return this.history
      .filter((e) => e.status === "failed" || e.status === "aborted")
      .slice(0, limit);
  }

  /**
   * Clear execution history
   */
  async clearHistory(): Promise<void> {
    this.history = [];
    await this.persistHistory();
  }

  // --------------------------------------------------------------------------
  // Persistence
  // --------------------------------------------------------------------------

  private async loadRoutines(): Promise<void> {
    const filePath = join(this.storeDir, ROUTINES_FILE);
    if (!existsSync(filePath)) {
      return;
    }

    try {
      const data = readFileSync(filePath, "utf-8");
      const parsed = JSON.parse(data) as { routines: RoutineDefinition[] };

      this.routines.clear();
      for (const routine of parsed.routines ?? []) {
        this.routines.set(routine.id, routine);
      }
    } catch (err) {
      console.error("Failed to load routines:", err);
    }
  }

  private async persistRoutines(): Promise<void> {
    const filePath = join(this.storeDir, ROUTINES_FILE);
    this.ensureStoreDir();

    try {
      const data = {
        routines: Array.from(this.routines.values()),
        updatedAt: new Date().toISOString(),
      };
      writeFileSync(filePath, JSON.stringify(data, null, 2), "utf-8");
    } catch (err) {
      console.error("Failed to persist routines:", err);
    }
  }

  private async loadHistory(): Promise<void> {
    const filePath = join(this.storeDir, HISTORY_FILE);
    if (!existsSync(filePath)) {
      return;
    }

    try {
      const data = readFileSync(filePath, "utf-8");
      const parsed = JSON.parse(data) as { executions: RoutineExecution[] };

      this.history = (parsed.executions ?? []).map((e) => ({
        ...e,
        startedAt: new Date(e.startedAt),
        completedAt: e.completedAt ? new Date(e.completedAt) : undefined,
        stepResults: e.stepResults.map((s) => ({
          ...s,
          startedAt: new Date(s.startedAt),
          completedAt: s.completedAt ? new Date(s.completedAt) : undefined,
        })),
      }));
    } catch (err) {
      console.error("Failed to load history:", err);
    }
  }

  private async persistHistory(): Promise<void> {
    const filePath = join(this.storeDir, HISTORY_FILE);
    this.ensureStoreDir();

    try {
      const data = {
        executions: this.history,
        updatedAt: new Date().toISOString(),
      };
      writeFileSync(filePath, JSON.stringify(data, null, 2), "utf-8");
    } catch (err) {
      console.error("Failed to persist history:", err);
    }
  }

  // --------------------------------------------------------------------------
  // Statistics
  // --------------------------------------------------------------------------

  /**
   * Get routine execution statistics
   */
  getStats(): {
    totalRoutines: number;
    enabledRoutines: number;
    totalExecutions: number;
    successfulExecutions: number;
    failedExecutions: number;
    lastExecutionAt?: Date;
    averageExecutionTimeMs?: number;
  } {
    const completedExecutions = this.history.filter((e) => e.durationMs !== undefined);
    const successfulCount = this.history.filter((e) => e.status === "completed").length;
    const failedCount = this.history.filter(
      (e) => e.status === "failed" || e.status === "aborted",
    ).length;

    let avgTime: number | undefined;
    if (completedExecutions.length > 0) {
      const totalTime = completedExecutions.reduce((sum, e) => sum + (e.durationMs ?? 0), 0);
      avgTime = Math.round(totalTime / completedExecutions.length);
    }

    return {
      totalRoutines: this.routines.size,
      enabledRoutines: this.listEnabledRoutines().length,
      totalExecutions: this.history.length,
      successfulExecutions: successfulCount,
      failedExecutions: failedCount,
      lastExecutionAt: this.history[0]?.startedAt,
      averageExecutionTimeMs: avgTime,
    };
  }
}

// ============================================================================
// Singleton Instance
// ============================================================================

let globalStore: RoutineStore | null = null;

/**
 * Get or create the global routine store
 */
export async function getRoutineStore(storeDir?: string): Promise<RoutineStore> {
  if (!globalStore) {
    globalStore = new RoutineStore(storeDir);
    await globalStore.init();
  }
  return globalStore;
}

/**
 * Reset the global store (for testing)
 */
export function resetRoutineStore(): void {
  globalStore = null;
}
