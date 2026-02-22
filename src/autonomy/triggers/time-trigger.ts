/**
 * Time Trigger
 *
 * Fires events at specific times of day (morning, evening).
 */

import type {
  TimeTrigger,
  TimeTriggerConfig,
  TimeTriggerEvent,
  TriggerEventHandler,
} from "./trigger-types.js";

// ============================================================================
// Default Configuration
// ============================================================================

export const DEFAULT_TIME_TRIGGER_CONFIG: TimeTriggerConfig = {
  enabled: true,
  morningHour: 7,
  eveningHour: 21,
  timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
};

// ============================================================================
// Time Trigger Implementation
// ============================================================================

export class TimeTriggerManager {
  private trigger: TimeTrigger;
  private checkInterval: ReturnType<typeof setInterval> | null = null;
  private eventHandler: TriggerEventHandler | null = null;

  constructor(config: Partial<TimeTriggerConfig> = {}) {
    const fullConfig = { ...DEFAULT_TIME_TRIGGER_CONFIG, ...config };

    this.trigger = {
      id: "time-trigger",
      name: "Time of Day Trigger",
      kind: "time",
      enabled: fullConfig.enabled,
      status: fullConfig.enabled ? "active" : "disabled",
      fireCount: 0,
      config: fullConfig,
    };
  }

  // --------------------------------------------------------------------------
  // Lifecycle
  // --------------------------------------------------------------------------

  start(handler: TriggerEventHandler): void {
    if (this.checkInterval) {
      return; // Already running
    }

    this.eventHandler = handler;
    this.trigger.status = "active";

    // Check every minute
    this.checkInterval = setInterval(() => {
      this.checkAndFire().catch((err) => {
        this.trigger.status = "error";
        this.trigger.lastError = String(err);
      });
    }, 60 * 1000);

    // Also check immediately
    this.checkAndFire().catch((err) => {
      this.trigger.status = "error";
      this.trigger.lastError = String(err);
    });
  }

  stop(): void {
    if (this.checkInterval) {
      clearInterval(this.checkInterval);
      this.checkInterval = null;
    }
    this.trigger.status = "paused";
  }

  // --------------------------------------------------------------------------
  // Time Checking
  // --------------------------------------------------------------------------

  private async checkAndFire(): Promise<void> {
    if (!this.trigger.enabled || !this.eventHandler) {
      return;
    }

    const now = new Date();
    const { hour, minute } = this.getCurrentTimeInTimezone(this.trigger.config.timezone);

    // Check morning trigger (fire within first 5 minutes of the hour)
    if (
      hour === this.trigger.config.morningHour &&
      minute < 5 &&
      !this.firedToday(this.trigger.lastMorningFired)
    ) {
      this.trigger.lastMorningFired = now;
      await this.fireEvent({
        type: "time:morning",
        hour,
        minute,
        timezone: this.trigger.config.timezone,
        timestamp: now,
      });
    }

    // Check evening trigger
    if (
      hour === this.trigger.config.eveningHour &&
      minute < 5 &&
      !this.firedToday(this.trigger.lastEveningFired)
    ) {
      this.trigger.lastEveningFired = now;
      await this.fireEvent({
        type: "time:evening",
        hour,
        minute,
        timezone: this.trigger.config.timezone,
        timestamp: now,
      });
    }
  }

  private getCurrentTimeInTimezone(timezone: string): { hour: number; minute: number } {
    const now = new Date();
    const formatter = new Intl.DateTimeFormat("en-US", {
      timeZone: timezone,
      hour: "numeric",
      minute: "numeric",
      hour12: false,
    });

    const parts = formatter.formatToParts(now);
    const hour = parseInt(parts.find((p) => p.type === "hour")?.value ?? "0", 10);
    const minute = parseInt(parts.find((p) => p.type === "minute")?.value ?? "0", 10);

    return { hour, minute };
  }

  private firedToday(lastFired?: Date): boolean {
    if (!lastFired) return false;

    const now = new Date();
    return (
      lastFired.getFullYear() === now.getFullYear() &&
      lastFired.getMonth() === now.getMonth() &&
      lastFired.getDate() === now.getDate()
    );
  }

  private async fireEvent(event: TimeTriggerEvent): Promise<void> {
    this.trigger.lastFired = new Date();
    this.trigger.fireCount++;

    if (this.eventHandler) {
      await this.eventHandler(event);
    }
  }

  // --------------------------------------------------------------------------
  // Configuration
  // --------------------------------------------------------------------------

  updateConfig(config: Partial<TimeTriggerConfig>): void {
    this.trigger.config = { ...this.trigger.config, ...config };

    if (config.enabled !== undefined) {
      this.trigger.enabled = config.enabled;
      if (!config.enabled) {
        this.stop();
      } else if (!this.checkInterval) {
        // Restart if enabled and not running
        if (this.eventHandler) {
          this.start(this.eventHandler);
        }
      }
    }
  }

  setEnabled(enabled: boolean): void {
    this.updateConfig({ enabled });
  }

  // --------------------------------------------------------------------------
  // Status
  // --------------------------------------------------------------------------

  getStatus(): {
    id: string;
    kind: string;
    status: string;
    enabled: boolean;
    config: TimeTriggerConfig;
    lastFired?: Date;
    fireCount: number;
    lastMorningFired?: Date;
    lastEveningFired?: Date;
  } {
    return {
      id: this.trigger.id,
      kind: this.trigger.kind,
      status: this.trigger.status,
      enabled: this.trigger.enabled,
      config: this.trigger.config,
      lastFired: this.trigger.lastFired,
      fireCount: this.trigger.fireCount,
      lastMorningFired: this.trigger.lastMorningFired,
      lastEveningFired: this.trigger.lastEveningFired,
    };
  }

  // --------------------------------------------------------------------------
  // Manual Trigger (for testing)
  // --------------------------------------------------------------------------

  async fireMorning(): Promise<void> {
    if (!this.eventHandler) return;

    const { hour, minute } = this.getCurrentTimeInTimezone(this.trigger.config.timezone);
    await this.fireEvent({
      type: "time:morning",
      hour,
      minute,
      timezone: this.trigger.config.timezone,
      timestamp: new Date(),
    });
  }

  async fireEvening(): Promise<void> {
    if (!this.eventHandler) return;

    const { hour, minute } = this.getCurrentTimeInTimezone(this.trigger.config.timezone);
    await this.fireEvent({
      type: "time:evening",
      hour,
      minute,
      timezone: this.trigger.config.timezone,
      timestamp: new Date(),
    });
  }
}
