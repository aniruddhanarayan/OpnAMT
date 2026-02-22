/**
 * Audit Logging for Autonomous Actions
 *
 * Provides a complete audit trail for all autonomous actions,
 * including approvals, denials, and execution results.
 */

import fs from "node:fs/promises";
import path from "node:path";
import type { AutonomyAuditEntry, AutonomousTask, TaskExecutionResult } from "../task-types.js";

// ============================================================================
// Audit Log Manager
// ============================================================================

export type AuditLogConfig = {
  /** Enable audit logging */
  enabled: boolean;
  /** Path to audit log file */
  logPath: string;
  /** Maximum log file size in bytes before rotation */
  maxFileSizeBytes: number;
  /** Number of rotated files to keep */
  maxRotatedFiles: number;
  /** Whether to log to console as well */
  consoleLog: boolean;
};

const DEFAULT_CONFIG: AuditLogConfig = {
  enabled: true,
  logPath: "", // Set dynamically based on opnamt home
  maxFileSizeBytes: 10 * 1024 * 1024, // 10 MB
  maxRotatedFiles: 5,
  consoleLog: false,
};

let config: AuditLogConfig = { ...DEFAULT_CONFIG };
let initialized = false;

/**
 * Initialize the audit log with configuration.
 */
export function initAuditLog(logPath: string, options?: Partial<AuditLogConfig>): void {
  config = {
    ...DEFAULT_CONFIG,
    ...options,
    logPath,
  };
  initialized = true;
}

/**
 * Generate unique audit entry ID.
 */
function generateAuditId(): string {
  const timestamp = Date.now().toString(36);
  const random = Math.random().toString(36).slice(2, 8);
  return `audit_${timestamp}_${random}`;
}

/**
 * Log an autonomous action to the audit trail.
 */
export async function logAuditEntry(entry: Omit<AutonomyAuditEntry, "id" | "ts">): Promise<string> {
  if (!config.enabled) {
    return "";
  }

  const auditEntry: AutonomyAuditEntry = {
    id: generateAuditId(),
    ts: Date.now(),
    ...entry,
  };

  const line = JSON.stringify(auditEntry) + "\n";

  if (config.consoleLog) {
    const statusEmoji = auditEntry.status === "ok" ? "✓" : auditEntry.status === "error" ? "✗" : "?";
    console.log(
      `[autonomy:audit] ${statusEmoji} ${auditEntry.taskName} (${auditEntry.category ?? "uncategorized"}) - ${auditEntry.status}`,
    );
  }

  if (initialized && config.logPath) {
    try {
      await ensureLogDir();
      await checkRotation();
      await fs.appendFile(config.logPath, line, "utf-8");
    } catch (err) {
      console.error("[autonomy:audit] Failed to write audit log:", err);
    }
  }

  return auditEntry.id;
}

/**
 * Create audit entry from task and execution result.
 */
export async function logTaskExecution(
  task: AutonomousTask,
  result: TaskExecutionResult,
  approval?: {
    required: boolean;
    approvalId?: string;
    approvedBy?: string;
    approvedAtMs?: number;
    deniedReason?: string;
  },
): Promise<string> {
  return logAuditEntry({
    taskId: task.id,
    taskName: task.name,
    category: task.actionCategory,
    autonomyLevel: task.autonomyLevel,
    preAuthorized: task.preAuthorized,
    status: result.status,
    action: task.action,
    trigger: task.trigger,
    approval,
    durationMs: result.durationMs,
    error: result.error,
    context: task.metadata,
  });
}

/**
 * Query audit log entries.
 */
export async function queryAuditLog(query: AuditLogQuery): Promise<AutonomyAuditEntry[]> {
  if (!initialized || !config.logPath) {
    return [];
  }

  try {
    const content = await fs.readFile(config.logPath, "utf-8");
    const lines = content.trim().split("\n").filter(Boolean);
    let entries: AutonomyAuditEntry[] = lines.map((line) => JSON.parse(line));

    // Apply filters
    if (query.taskId) {
      entries = entries.filter((e) => e.taskId === query.taskId);
    }
    if (query.taskName) {
      entries = entries.filter((e) => e.taskName.includes(query.taskName!));
    }
    if (query.category) {
      entries = entries.filter((e) => e.category === query.category);
    }
    if (query.status) {
      entries = entries.filter((e) => e.status === query.status);
    }
    if (query.fromTs) {
      entries = entries.filter((e) => e.ts >= query.fromTs!);
    }
    if (query.toTs) {
      entries = entries.filter((e) => e.ts <= query.toTs!);
    }
    if (query.autonomyLevel) {
      entries = entries.filter((e) => e.autonomyLevel === query.autonomyLevel);
    }

    // Sort by timestamp descending (newest first)
    entries.sort((a, b) => b.ts - a.ts);

    // Apply limit
    if (query.limit) {
      entries = entries.slice(0, query.limit);
    }

    return entries;
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === "ENOENT") {
      return [];
    }
    throw err;
  }
}

export type AuditLogQuery = {
  taskId?: string;
  taskName?: string;
  category?: string;
  status?: string;
  autonomyLevel?: string;
  fromTs?: number;
  toTs?: number;
  limit?: number;
};

/**
 * Get audit log statistics.
 */
export async function getAuditStats(fromTs?: number, toTs?: number): Promise<AuditStats> {
  const entries = await queryAuditLog({ fromTs, toTs });

  const stats: AuditStats = {
    totalActions: entries.length,
    byStatus: {},
    byCategory: {},
    byAutonomyLevel: {},
    approvalStats: {
      required: 0,
      approved: 0,
      denied: 0,
      timedOut: 0,
    },
    errorCount: 0,
    avgDurationMs: 0,
  };

  let totalDuration = 0;
  let durationCount = 0;

  for (const entry of entries) {
    // By status
    stats.byStatus[entry.status] = (stats.byStatus[entry.status] ?? 0) + 1;

    // By category
    if (entry.category) {
      stats.byCategory[entry.category] = (stats.byCategory[entry.category] ?? 0) + 1;
    }

    // By autonomy level
    stats.byAutonomyLevel[entry.autonomyLevel] = (stats.byAutonomyLevel[entry.autonomyLevel] ?? 0) + 1;

    // Approval stats
    if (entry.approval?.required) {
      stats.approvalStats.required++;
      if (entry.approval.approvedAtMs) {
        stats.approvalStats.approved++;
      } else if (entry.approval.deniedReason) {
        stats.approvalStats.denied++;
      } else if (entry.status === "pending_approval") {
        stats.approvalStats.timedOut++;
      }
    }

    // Errors
    if (entry.status === "error") {
      stats.errorCount++;
    }

    // Duration
    if (entry.durationMs !== undefined) {
      totalDuration += entry.durationMs;
      durationCount++;
    }
  }

  stats.avgDurationMs = durationCount > 0 ? totalDuration / durationCount : 0;

  return stats;
}

export type AuditStats = {
  totalActions: number;
  byStatus: Record<string, number>;
  byCategory: Record<string, number>;
  byAutonomyLevel: Record<string, number>;
  approvalStats: {
    required: number;
    approved: number;
    denied: number;
    timedOut: number;
  };
  errorCount: number;
  avgDurationMs: number;
};

// ============================================================================
// Log Rotation
// ============================================================================

/**
 * Ensure log directory exists.
 */
async function ensureLogDir(): Promise<void> {
  const dir = path.dirname(config.logPath);
  await fs.mkdir(dir, { recursive: true });
}

/**
 * Check if log rotation is needed and perform it.
 */
async function checkRotation(): Promise<void> {
  try {
    const stat = await fs.stat(config.logPath);
    if (stat.size >= config.maxFileSizeBytes) {
      await rotateLog();
    }
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code !== "ENOENT") {
      throw err;
    }
    // File doesn't exist yet, no rotation needed
  }
}

/**
 * Rotate the log file.
 */
async function rotateLog(): Promise<void> {
  const basePath = config.logPath;

  // Shift existing rotated files
  for (let i = config.maxRotatedFiles - 1; i >= 1; i--) {
    const oldPath = `${basePath}.${i}`;
    const newPath = `${basePath}.${i + 1}`;
    try {
      await fs.rename(oldPath, newPath);
    } catch {
      // File doesn't exist, continue
    }
  }

  // Rotate current log
  try {
    await fs.rename(basePath, `${basePath}.1`);
  } catch {
    // File doesn't exist
  }

  // Delete oldest file if it exceeds max
  try {
    await fs.unlink(`${basePath}.${config.maxRotatedFiles + 1}`);
  } catch {
    // File doesn't exist
  }
}

/**
 * Clear the audit log (for testing/reset).
 */
export async function clearAuditLog(): Promise<void> {
  if (!initialized || !config.logPath) {
    return;
  }

  try {
    await fs.unlink(config.logPath);
    // Also clear rotated files
    for (let i = 1; i <= config.maxRotatedFiles; i++) {
      try {
        await fs.unlink(`${config.logPath}.${i}`);
      } catch {
        // File doesn't exist
      }
    }
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code !== "ENOENT") {
      throw err;
    }
  }
}
