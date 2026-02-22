/**
 * Autonomy CLI Commands
 *
 * CLI interface for managing autonomous operation features.
 */

import type { Command } from "commander";
import { loadConfig } from "../config/config.js";
import { defaultRuntime } from "../runtime.js";
import { formatDocsLink } from "../terminal/links.js";
import { colorize, isRich, theme } from "../terminal/theme.js";
import type { AutonomyConfig } from "../config/types.autonomy.js";

// ============================================================================
// Types
// ============================================================================

type AutonomyCommandOptions = {
  json?: boolean;
  verbose?: boolean;
};

// ============================================================================
// Helpers
// ============================================================================

function getAutonomyConfig(): AutonomyConfig | undefined {
  const cfg = loadConfig();
  return (cfg as { autonomy?: AutonomyConfig }).autonomy;
}

function formatDate(date: Date | undefined): string {
  if (!date) return "-";
  return date.toLocaleString();
}

// ============================================================================
// Status Command
// ============================================================================

async function runAutonomyStatus(opts: AutonomyCommandOptions): Promise<void> {
  const autonomyConfig = getAutonomyConfig();

  if (opts.json) {
    defaultRuntime.log(
      JSON.stringify(
        {
          enabled: autonomyConfig?.enabled ?? false,
          level: autonomyConfig?.level ?? "off",
          config: autonomyConfig,
        },
        null,
        2,
      ),
    );
    return;
  }

  const rich = isRich();
  const heading = (text: string) => colorize(rich, theme.heading, text);
  const muted = (text: string) => colorize(rich, theme.muted, text);
  const info = (text: string) => colorize(rich, theme.info, text);
  const success = (text: string) => colorize(rich, theme.success, text);
  const warn = (text: string) => colorize(rich, theme.warn, text);
  const label = (text: string) => muted(`${text}:`);

  const enabled = autonomyConfig?.enabled ?? false;
  const level = autonomyConfig?.level ?? "limited";

  const lines = [
    heading("Autonomy Status"),
    "",
    `${label("Enabled")} ${enabled ? success("yes") : muted("no")}`,
    `${label("Level")} ${info(level)}`,
    "",
    heading("Components"),
    "",
  ];

  // Triggers
  const triggersEnabled = autonomyConfig?.triggers?.enabled !== false;
  lines.push(`${label("Triggers")} ${triggersEnabled ? success("enabled") : muted("disabled")}`);
  if (triggersEnabled) {
    const calendar = autonomyConfig?.triggers?.calendar?.enabled !== false;
    const email = autonomyConfig?.triggers?.email?.enabled ?? false;
    const location = autonomyConfig?.triggers?.location?.enabled ?? false;
    const time = autonomyConfig?.triggers?.time?.enabled !== false;
    lines.push(`  ${muted("Calendar:")} ${calendar ? info("on") : muted("off")}`);
    lines.push(`  ${muted("Email:")} ${email ? info("on") : muted("off")}`);
    lines.push(`  ${muted("Location:")} ${location ? info("on") : muted("off")}`);
    lines.push(`  ${muted("Time:")} ${time ? info("on") : muted("off")}`);
  }
  lines.push("");

  // Routines
  const routinesEnabled = autonomyConfig?.routines?.enabled !== false;
  lines.push(`${label("Routines")} ${routinesEnabled ? success("enabled") : muted("disabled")}`);
  if (routinesEnabled) {
    const builtIn = autonomyConfig?.routines?.builtIn ?? [];
    lines.push(`  ${muted("Built-in:")} ${builtIn.length > 0 ? info(builtIn.join(", ")) : muted("none")}`);
  }
  lines.push("");

  // Notifications
  const notificationsEnabled = autonomyConfig?.notifications?.enabled !== false;
  lines.push(`${label("Notifications")} ${notificationsEnabled ? success("enabled") : muted("disabled")}`);
  if (notificationsEnabled) {
    const quietHours = autonomyConfig?.notifications?.quietHours?.enabled;
    const channel = autonomyConfig?.notifications?.defaultChannel ?? "default";
    lines.push(`  ${muted("Channel:")} ${info(channel)}`);
    lines.push(`  ${muted("Quiet hours:")} ${quietHours ? warn("enabled") : muted("off")}`);
  }
  lines.push("");

  // Safety
  lines.push(heading("Safety"));
  lines.push("");
  const auditLog = autonomyConfig?.safety?.auditLog !== false;
  const maxPerHour = autonomyConfig?.safety?.maxActionsPerHour ?? 20;
  const maxPerDay = autonomyConfig?.safety?.maxActionsPerDay ?? 100;
  lines.push(`${label("Audit log")} ${auditLog ? success("enabled") : warn("disabled")}`);
  lines.push(`${label("Rate limits")} ${info(`${maxPerHour}/hour, ${maxPerDay}/day`)}`);

  // Pre-auth
  const preAuth = autonomyConfig?.preAuth;
  if (preAuth) {
    lines.push("");
    lines.push(heading("Pre-Authorization"));
    lines.push("");
    if (preAuth.allowed?.length) {
      lines.push(`${label("Allowed")} ${info(preAuth.allowed.join(", "))}`);
    }
    if (preAuth.requireApproval?.length) {
      lines.push(`${label("Require approval")} ${warn(preAuth.requireApproval.join(", "))}`);
    }
  }

  defaultRuntime.log(lines.join("\n"));
}

// ============================================================================
// Triggers Command
// ============================================================================

async function runTriggersStatus(opts: AutonomyCommandOptions): Promise<void> {
  const { getTriggerManager } = await import("../autonomy/triggers/index.js");

  const manager = getTriggerManager();
  const status = manager.getDetailedStatus();

  if (opts.json) {
    defaultRuntime.log(JSON.stringify(status, null, 2));
    return;
  }

  const rich = isRich();
  const heading = (text: string) => colorize(rich, theme.heading, text);
  const muted = (text: string) => colorize(rich, theme.muted, text);
  const info = (text: string) => colorize(rich, theme.info, text);
  const success = (text: string) => colorize(rich, theme.success, text);
  const warn = (text: string) => colorize(rich, theme.warn, text);
  const label = (text: string) => muted(`${text}:`);

  const lines = [
    heading("Trigger System"),
    "",
    `${label("Running")} ${status.manager.running ? success("yes") : muted("no")}`,
    `${label("Total events")} ${info(String(status.manager.totalEventsFired))}`,
    `${label("Last event")} ${formatDate(status.manager.lastEventAt)}`,
    "",
    heading("Triggers"),
    "",
  ];

  // Time trigger
  const time = status.time;
  const timeStatus = time.enabled ? (time.status === "active" ? success("active") : warn(time.status)) : muted("disabled");
  lines.push(`${label("Time")} ${timeStatus}`);
  lines.push(`  ${muted("Morning hour:")} ${info(String(time.config.morningHour))}`);
  lines.push(`  ${muted("Evening hour:")} ${info(String(time.config.eveningHour))}`);
  lines.push(`  ${muted("Fire count:")} ${info(String(time.fireCount))}`);
  lines.push("");

  // Calendar trigger
  const calendar = status.calendar;
  const calendarStatus = calendar.enabled
    ? calendar.status === "active"
      ? success("active")
      : calendar.status === "error"
        ? warn(calendar.status)
        : muted(calendar.status)
    : muted("disabled");
  lines.push(`${label("Calendar")} ${calendarStatus}`);
  lines.push(`  ${muted("Poll interval:")} ${info(`${calendar.config.pollIntervalMs}ms`)}`);
  lines.push(`  ${muted("Reminder window:")} ${info(`${calendar.config.reminderWindowMinutes} min`)}`);
  lines.push(`  ${muted("Watched events:")} ${info(String(calendar.watchedEventCount))}`);
  lines.push(`  ${muted("Fire count:")} ${info(String(calendar.fireCount))}`);
  if (calendar.lastError) {
    lines.push(`  ${warn("Error:")} ${calendar.lastError}`);
  }
  lines.push("");

  // Email trigger
  const email = status.email;
  const emailStatus = email.enabled
    ? email.status === "active"
      ? success("active")
      : warn(email.status)
    : muted("disabled");
  lines.push(`${label("Email")} ${emailStatus}`);
  lines.push(`  ${muted("Poll interval:")} ${info(`${email.config.pollIntervalMs}ms`)}`);
  lines.push(`  ${muted("Processed:")} ${info(String(email.processedCount))}`);
  lines.push(`  ${muted("Fire count:")} ${info(String(email.fireCount))}`);
  if (email.lastError) {
    lines.push(`  ${warn("Error:")} ${email.lastError}`);
  }
  lines.push("");

  // Location trigger
  const location = status.location;
  const locationStatus = location.enabled ? success("enabled") : muted("disabled");
  lines.push(`${label("Location")} ${locationStatus}`);
  lines.push(`  ${muted("Geofences:")} ${info(String(location.geofenceCount))}`);
  lines.push(`  ${muted("Current zones:")} ${info(location.currentGeofences.join(", ") || "none")}`);
  lines.push(`  ${muted("Fire count:")} ${info(String(location.fireCount))}`);
  if (location.lastKnownLocation) {
    lines.push(
      `  ${muted("Last location:")} ${info(
        `${location.lastKnownLocation.lat.toFixed(4)}, ${location.lastKnownLocation.lng.toFixed(4)}`,
      )}`,
    );
  }

  defaultRuntime.log(lines.join("\n"));
}

// ============================================================================
// Routines Commands
// ============================================================================

async function runRoutinesList(opts: AutonomyCommandOptions): Promise<void> {
  const { getRoutineManager } = await import("../autonomy/routines/index.js");

  const manager = await getRoutineManager();
  const routines = manager.listRoutines();
  const status = manager.getStatus();

  if (opts.json) {
    defaultRuntime.log(JSON.stringify({ status, routines }, null, 2));
    return;
  }

  const rich = isRich();
  const heading = (text: string) => colorize(rich, theme.heading, text);
  const muted = (text: string) => colorize(rich, theme.muted, text);
  const info = (text: string) => colorize(rich, theme.info, text);
  const success = (text: string) => colorize(rich, theme.success, text);
  const warn = (text: string) => colorize(rich, theme.warn, text);
  const label = (text: string) => muted(`${text}:`);

  const lines = [
    heading("Routine System"),
    "",
    `${label("Running")} ${status.running ? success("yes") : muted("no")}`,
    `${label("Total routines")} ${info(String(status.routineCount))}`,
    `${label("Enabled")} ${info(String(status.enabledCount))}`,
    `${label("Active executions")} ${info(String(status.activeExecutions))}`,
    `${label("Total executions")} ${info(String(status.totalExecutions))}`,
    "",
    heading("Routines"),
    "",
  ];

  if (routines.length === 0) {
    lines.push(muted("No routines configured."));
  } else {
    for (const routine of routines) {
      const enabledLabel = routine.enabled ? success("enabled") : muted("disabled");
      lines.push(`${info(routine.id)} ${enabledLabel}`);
      lines.push(`  ${muted("Name:")} ${routine.name}`);
      if (routine.description) {
        lines.push(`  ${muted("Description:")} ${routine.description}`);
      }
      lines.push(`  ${muted("Trigger:")} ${info(routine.trigger.kind)}`);
      if (routine.trigger.kind === "time") {
        lines.push(
          `  ${muted("Time:")} ${info(`${routine.trigger.hour ?? 0}:${String(routine.trigger.minute ?? 0).padStart(2, "0")}`)}`,
        );
      }
      lines.push(`  ${muted("Steps:")} ${info(String(routine.steps.length))}`);
      if (routine.tags?.length) {
        lines.push(`  ${muted("Tags:")} ${muted(routine.tags.join(", "))}`);
      }
      lines.push("");
    }
  }

  defaultRuntime.log(lines.join("\n"));
}

async function runRoutineHistory(opts: AutonomyCommandOptions & { limit?: number }): Promise<void> {
  const { getRoutineManager } = await import("../autonomy/routines/index.js");

  const manager = await getRoutineManager();
  const history = manager.getExecutionHistory(opts.limit ?? 20);

  if (opts.json) {
    defaultRuntime.log(JSON.stringify(history, null, 2));
    return;
  }

  const rich = isRich();
  const heading = (text: string) => colorize(rich, theme.heading, text);
  const muted = (text: string) => colorize(rich, theme.muted, text);
  const info = (text: string) => colorize(rich, theme.info, text);
  const success = (text: string) => colorize(rich, theme.success, text);
  const warn = (text: string) => colorize(rich, theme.warn, text);
  const error = (text: string) => colorize(rich, theme.error, text);

  const lines = [heading("Routine Execution History"), ""];

  if (history.length === 0) {
    lines.push(muted("No execution history."));
  } else {
    for (const exec of history) {
      const statusColor =
        exec.status === "completed"
          ? success
          : exec.status === "failed" || exec.status === "aborted"
            ? error
            : warn;
      lines.push(
        `${info(exec.routineId)} ${statusColor(exec.status)} ${muted(formatDate(exec.startedAt))}`,
      );
      if (exec.durationMs) {
        lines.push(`  ${muted("Duration:")} ${info(`${exec.durationMs}ms`)}`);
      }
      lines.push(`  ${muted("Triggered by:")} ${info(exec.triggeredBy)}`);
      if (exec.error) {
        lines.push(`  ${error("Error:")} ${exec.error}`);
      }
      lines.push("");
    }
  }

  defaultRuntime.log(lines.join("\n"));
}

async function runRoutineRun(routineId: string, opts: AutonomyCommandOptions): Promise<void> {
  const { getRoutineManager } = await import("../autonomy/routines/index.js");

  const manager = await getRoutineManager();

  defaultRuntime.log(`Running routine: ${routineId}`);

  try {
    const execution = await manager.executeRoutine(routineId, "cli:manual");

    if (opts.json) {
      defaultRuntime.log(JSON.stringify(execution, null, 2));
      return;
    }

    const rich = isRich();
    const success = (text: string) => colorize(rich, theme.success, text);
    const error = (text: string) => colorize(rich, theme.error, text);
    const info = (text: string) => colorize(rich, theme.info, text);
    const muted = (text: string) => colorize(rich, theme.muted, text);

    const statusLabel =
      execution.status === "completed" ? success("completed") : error(execution.status);

    defaultRuntime.log(`\nExecution ${statusLabel}`);
    defaultRuntime.log(`Duration: ${info(`${execution.durationMs}ms`)}`);
    defaultRuntime.log(`Steps: ${info(String(execution.stepResults.length))}`);

    for (const step of execution.stepResults) {
      const stepStatus =
        step.status === "success"
          ? success(step.status)
          : step.status === "skipped"
            ? muted(step.status)
            : error(step.status);
      defaultRuntime.log(`  ${muted(step.stepName)}: ${stepStatus}`);
    }

    if (execution.error) {
      defaultRuntime.log(`\nError: ${error(execution.error)}`);
    }
  } catch (err) {
    defaultRuntime.error(`Failed to run routine: ${err}`);
    process.exitCode = 1;
  }
}

// ============================================================================
// Audit Commands
// ============================================================================

async function runAuditList(
  opts: AutonomyCommandOptions & { limit?: number; category?: string },
): Promise<void> {
  const { getAuditLog } = await import("../autonomy/safety/audit-log.js");

  const auditLog = await getAuditLog();
  const entries = await auditLog.query({
    limit: opts.limit ?? 50,
    category: opts.category,
  });

  if (opts.json) {
    defaultRuntime.log(JSON.stringify(entries, null, 2));
    return;
  }

  const rich = isRich();
  const heading = (text: string) => colorize(rich, theme.heading, text);
  const muted = (text: string) => colorize(rich, theme.muted, text);
  const info = (text: string) => colorize(rich, theme.info, text);
  const success = (text: string) => colorize(rich, theme.success, text);
  const error = (text: string) => colorize(rich, theme.error, text);

  const lines = [heading("Audit Log"), ""];

  if (entries.length === 0) {
    lines.push(muted("No audit entries."));
  } else {
    for (const entry of entries) {
      const outcomeLabel =
        entry.outcome === "success"
          ? success("success")
          : entry.outcome === "approved"
            ? success("approved")
            : entry.outcome === "denied"
              ? error("denied")
              : error(entry.outcome);

      lines.push(`${muted(formatDate(new Date(entry.timestamp)))} ${info(entry.category)} ${outcomeLabel}`);
      lines.push(`  ${muted("Task:")} ${entry.taskId ?? "-"}`);
      lines.push(`  ${muted("Action:")} ${entry.action}`);
      if (entry.autonomyLevel) {
        lines.push(`  ${muted("Level:")} ${info(entry.autonomyLevel)}`);
      }
      if (entry.error) {
        lines.push(`  ${error("Error:")} ${entry.error}`);
      }
      lines.push("");
    }
  }

  defaultRuntime.log(lines.join("\n"));
}

// ============================================================================
// Register CLI
// ============================================================================

export function registerAutonomyCli(program: Command): void {
  const autonomy = program
    .command("autonomy")
    .description("Autonomous operation management")
    .addHelpText(
      "after",
      () =>
        `\n${theme.muted("Docs:")} ${formatDocsLink("/cli/autonomy", "docs.opnamt.ai/cli/autonomy")}\n`,
    );

  // Status command
  autonomy
    .command("status")
    .description("Show autonomy system status")
    .option("--json", "Output as JSON")
    .option("--verbose", "Verbose output")
    .action(async (opts: AutonomyCommandOptions) => {
      await runAutonomyStatus(opts);
    });

  // Triggers subcommand
  const triggers = autonomy.command("triggers").description("Manage event triggers");

  triggers
    .command("status")
    .description("Show trigger system status")
    .option("--json", "Output as JSON")
    .action(async (opts: AutonomyCommandOptions) => {
      await runTriggersStatus(opts);
    });

  // Routines subcommand
  const routines = autonomy.command("routines").description("Manage automated routines");

  routines
    .command("list")
    .description("List configured routines")
    .option("--json", "Output as JSON")
    .action(async (opts: AutonomyCommandOptions) => {
      await runRoutinesList(opts);
    });

  routines
    .command("history")
    .description("Show routine execution history")
    .option("--json", "Output as JSON")
    .option("--limit <n>", "Number of entries to show", "20")
    .action(async (opts: AutonomyCommandOptions & { limit?: string }) => {
      await runRoutineHistory({ ...opts, limit: opts.limit ? parseInt(opts.limit, 10) : undefined });
    });

  routines
    .command("run <routine-id>")
    .description("Manually run a routine")
    .option("--json", "Output as JSON")
    .action(async (routineId: string, opts: AutonomyCommandOptions) => {
      await runRoutineRun(routineId, opts);
    });

  // Audit subcommand
  const audit = autonomy.command("audit").description("View audit log");

  audit
    .command("list")
    .description("List audit entries")
    .option("--json", "Output as JSON")
    .option("--limit <n>", "Number of entries to show", "50")
    .option("--category <category>", "Filter by category")
    .action(async (opts: AutonomyCommandOptions & { limit?: string; category?: string }) => {
      await runAuditList({
        ...opts,
        limit: opts.limit ? parseInt(opts.limit, 10) : undefined,
      });
    });
}
