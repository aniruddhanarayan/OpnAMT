/**
 * Trigger Manager
 *
 * Central orchestration for all event triggers.
 * Manages lifecycle, event routing, and integration with the autonomy system.
 */

import type {
  TriggerEvent,
  TriggerEventHandler,
  TriggerManagerConfig,
  TriggerManagerStatus,
} from "./trigger-types.js";
import { TimeTriggerManager, DEFAULT_TIME_TRIGGER_CONFIG } from "./time-trigger.js";
import {
  CalendarTriggerManager,
  DEFAULT_CALENDAR_TRIGGER_CONFIG,
  type CalendarApiProvider,
} from "./calendar-trigger.js";
import {
  EmailTriggerManager,
  DEFAULT_EMAIL_TRIGGER_CONFIG,
  type EmailApiProvider,
} from "./email-trigger.js";
import {
  LocationTriggerManager,
  DEFAULT_LOCATION_TRIGGER_CONFIG,
  type LocationUpdate,
} from "./location-trigger.js";

// ============================================================================
// Default Configuration
// ============================================================================

export const DEFAULT_TRIGGER_MANAGER_CONFIG: TriggerManagerConfig = {
  enabled: true,
  time: DEFAULT_TIME_TRIGGER_CONFIG,
  calendar: DEFAULT_CALENDAR_TRIGGER_CONFIG,
  email: DEFAULT_EMAIL_TRIGGER_CONFIG,
  location: DEFAULT_LOCATION_TRIGGER_CONFIG,
};

// ============================================================================
// Event Handler Types
// ============================================================================

export type TriggerEventListener = (event: TriggerEvent) => void | Promise<void>;

// ============================================================================
// Trigger Manager Implementation
// ============================================================================

export class TriggerManager {
  private config: TriggerManagerConfig;
  private running = false;
  private eventListeners: TriggerEventListener[] = [];
  private totalEventsFired = 0;
  private lastEventAt?: Date;

  // Individual trigger managers
  private timeTrigger: TimeTriggerManager;
  private calendarTrigger: CalendarTriggerManager;
  private emailTrigger: EmailTriggerManager;
  private locationTrigger: LocationTriggerManager;

  constructor(config: Partial<TriggerManagerConfig> = {}) {
    this.config = { ...DEFAULT_TRIGGER_MANAGER_CONFIG, ...config };

    // Initialize individual triggers
    this.timeTrigger = new TimeTriggerManager(this.config.time);
    this.calendarTrigger = new CalendarTriggerManager(this.config.calendar);
    this.emailTrigger = new EmailTriggerManager(this.config.email);
    this.locationTrigger = new LocationTriggerManager(this.config.location);
  }

  // --------------------------------------------------------------------------
  // Lifecycle
  // --------------------------------------------------------------------------

  /**
   * Start all enabled triggers
   */
  start(): void {
    if (this.running) {
      return;
    }

    this.running = true;

    // Create the unified event handler
    const handler: TriggerEventHandler = async (event) => {
      await this.handleEvent(event);
    };

    // Start individual triggers
    if (this.config.time?.enabled) {
      this.timeTrigger.start(handler);
    }

    if (this.config.calendar?.enabled) {
      this.calendarTrigger.start(handler);
    }

    if (this.config.email?.enabled) {
      this.emailTrigger.start(handler);
    }

    if (this.config.location?.enabled) {
      this.locationTrigger.start(handler);
    }
  }

  /**
   * Stop all triggers
   */
  stop(): void {
    this.running = false;
    this.timeTrigger.stop();
    this.calendarTrigger.stop();
    this.emailTrigger.stop();
    this.locationTrigger.stop();
  }

  /**
   * Restart all triggers with current configuration
   */
  restart(): void {
    this.stop();
    this.start();
  }

  // --------------------------------------------------------------------------
  // Event Handling
  // --------------------------------------------------------------------------

  /**
   * Handle an event from any trigger
   */
  private async handleEvent(event: TriggerEvent): Promise<void> {
    this.totalEventsFired++;
    this.lastEventAt = new Date();

    // Notify all listeners
    for (const listener of this.eventListeners) {
      try {
        await listener(event);
      } catch (err) {
        console.error("Error in trigger event listener:", err);
      }
    }
  }

  /**
   * Register an event listener
   */
  onEvent(listener: TriggerEventListener): () => void {
    this.eventListeners.push(listener);

    // Return unsubscribe function
    return () => {
      const index = this.eventListeners.indexOf(listener);
      if (index >= 0) {
        this.eventListeners.splice(index, 1);
      }
    };
  }

  /**
   * Remove all event listeners
   */
  clearListeners(): void {
    this.eventListeners = [];
  }

  // --------------------------------------------------------------------------
  // API Providers
  // --------------------------------------------------------------------------

  /**
   * Set the calendar API provider (from Google Workspace plugin)
   */
  setCalendarApi(api: CalendarApiProvider): void {
    this.calendarTrigger.setCalendarApi(api);
  }

  /**
   * Set the email API provider (from Google Workspace plugin)
   */
  setEmailApi(api: EmailApiProvider): void {
    this.emailTrigger.setEmailApi(api);
  }

  // --------------------------------------------------------------------------
  // Location Updates
  // --------------------------------------------------------------------------

  /**
   * Process a location update from a mobile node
   */
  async onLocationUpdate(update: LocationUpdate): Promise<void> {
    await this.locationTrigger.onLocationUpdate(update);
  }

  // --------------------------------------------------------------------------
  // Configuration
  // --------------------------------------------------------------------------

  /**
   * Update configuration for all triggers
   */
  updateConfig(config: Partial<TriggerManagerConfig>): void {
    this.config = { ...this.config, ...config };

    if (config.time) {
      this.timeTrigger.updateConfig(config.time);
    }
    if (config.calendar) {
      this.calendarTrigger.updateConfig(config.calendar);
    }
    if (config.email) {
      this.emailTrigger.updateConfig(config.email);
    }
    if (config.location) {
      this.locationTrigger.updateConfig(config.location);
    }

    // Handle global enable/disable
    if (config.enabled !== undefined) {
      if (config.enabled && !this.running) {
        this.start();
      } else if (!config.enabled && this.running) {
        this.stop();
      }
    }
  }

  /**
   * Enable or disable all triggers
   */
  setEnabled(enabled: boolean): void {
    this.updateConfig({ enabled });
  }

  // --------------------------------------------------------------------------
  // Individual Trigger Access
  // --------------------------------------------------------------------------

  /**
   * Get the time trigger manager
   */
  getTimeTrigger(): TimeTriggerManager {
    return this.timeTrigger;
  }

  /**
   * Get the calendar trigger manager
   */
  getCalendarTrigger(): CalendarTriggerManager {
    return this.calendarTrigger;
  }

  /**
   * Get the email trigger manager
   */
  getEmailTrigger(): EmailTriggerManager {
    return this.emailTrigger;
  }

  /**
   * Get the location trigger manager
   */
  getLocationTrigger(): LocationTriggerManager {
    return this.locationTrigger;
  }

  // --------------------------------------------------------------------------
  // Status
  // --------------------------------------------------------------------------

  /**
   * Get status of all triggers
   */
  getStatus(): TriggerManagerStatus {
    return {
      running: this.running,
      triggers: [
        {
          id: "time-trigger",
          kind: "time",
          status: this.timeTrigger.getStatus().status,
          lastFired: this.timeTrigger.getStatus().lastFired,
          fireCount: this.timeTrigger.getStatus().fireCount,
        },
        {
          id: "calendar-trigger",
          kind: "calendar",
          status: this.calendarTrigger.getStatus().status,
          lastFired: this.calendarTrigger.getStatus().lastFired,
          fireCount: this.calendarTrigger.getStatus().fireCount,
        },
        {
          id: "email-trigger",
          kind: "email",
          status: this.emailTrigger.getStatus().status,
          lastFired: this.emailTrigger.getStatus().lastFired,
          fireCount: this.emailTrigger.getStatus().fireCount,
        },
        {
          id: "location-trigger",
          kind: "location",
          status: this.locationTrigger.getStatus().status,
          lastFired: this.locationTrigger.getStatus().lastFired,
          fireCount: this.locationTrigger.getStatus().fireCount,
        },
      ],
      totalEventsFired: this.totalEventsFired,
      lastEventAt: this.lastEventAt,
    };
  }

  /**
   * Get detailed status including trigger-specific info
   */
  getDetailedStatus(): {
    manager: TriggerManagerStatus;
    time: ReturnType<TimeTriggerManager["getStatus"]>;
    calendar: ReturnType<CalendarTriggerManager["getStatus"]>;
    email: ReturnType<EmailTriggerManager["getStatus"]>;
    location: ReturnType<LocationTriggerManager["getStatus"]>;
  } {
    return {
      manager: this.getStatus(),
      time: this.timeTrigger.getStatus(),
      calendar: this.calendarTrigger.getStatus(),
      email: this.emailTrigger.getStatus(),
      location: this.locationTrigger.getStatus(),
    };
  }

  // --------------------------------------------------------------------------
  // Manual Triggers (for testing)
  // --------------------------------------------------------------------------

  /**
   * Manually fire a morning trigger
   */
  async fireMorning(): Promise<void> {
    await this.timeTrigger.fireMorning();
  }

  /**
   * Manually fire an evening trigger
   */
  async fireEvening(): Promise<void> {
    await this.timeTrigger.fireEvening();
  }
}

// ============================================================================
// Singleton Instance
// ============================================================================

let globalTriggerManager: TriggerManager | null = null;

/**
 * Get or create the global trigger manager instance
 */
export function getTriggerManager(config?: Partial<TriggerManagerConfig>): TriggerManager {
  if (!globalTriggerManager) {
    globalTriggerManager = new TriggerManager(config);
  }
  return globalTriggerManager;
}

/**
 * Reset the global trigger manager (for testing)
 */
export function resetTriggerManager(): void {
  if (globalTriggerManager) {
    globalTriggerManager.stop();
    globalTriggerManager = null;
  }
}
