/**
 * Location Trigger
 *
 * Monitors device location and fires triggers for geofence enter/exit events.
 * Integrates with mobile nodes (iOS/Android) for location updates.
 */

import type {
  LocationTrigger,
  LocationTriggerConfig,
  LocationTriggerEvent,
  GeofenceConfig,
  TriggerEventHandler,
} from "./trigger-types.js";

// ============================================================================
// Default Configuration
// ============================================================================

export const DEFAULT_LOCATION_TRIGGER_CONFIG: LocationTriggerConfig = {
  enabled: false, // Disabled by default
  geofences: [],
};

// ============================================================================
// Location Update Interface
// ============================================================================

export type LocationUpdate = {
  lat: number;
  lng: number;
  accuracy: number;
  timestamp: Date;
  source?: string; // Device ID or node ID
};

// ============================================================================
// Geofence Utilities
// ============================================================================

/**
 * Calculate distance between two points using Haversine formula
 * Returns distance in meters
 */
function haversineDistance(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number,
): number {
  const R = 6371000; // Earth's radius in meters
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

/**
 * Check if a point is inside a geofence
 */
function isInsideGeofence(
  lat: number,
  lng: number,
  geofence: GeofenceConfig,
): boolean {
  const distance = haversineDistance(lat, lng, geofence.lat, geofence.lng);
  return distance <= geofence.radiusMeters;
}

// ============================================================================
// Location Trigger Implementation
// ============================================================================

export class LocationTriggerManager {
  private trigger: LocationTrigger;
  private eventHandler: TriggerEventHandler | null = null;

  constructor(config: Partial<LocationTriggerConfig> = {}) {
    const fullConfig = { ...DEFAULT_LOCATION_TRIGGER_CONFIG, ...config };

    this.trigger = {
      id: "location-trigger",
      name: "Location Geofence Trigger",
      kind: "location",
      enabled: fullConfig.enabled,
      status: fullConfig.enabled ? "active" : "disabled",
      fireCount: 0,
      config: fullConfig,
      currentGeofences: new Set(),
    };
  }

  // --------------------------------------------------------------------------
  // Lifecycle
  // --------------------------------------------------------------------------

  start(handler: TriggerEventHandler): void {
    this.eventHandler = handler;
    this.trigger.status = "active";
  }

  stop(): void {
    this.trigger.status = "paused";
  }

  // --------------------------------------------------------------------------
  // Location Updates
  // --------------------------------------------------------------------------

  /**
   * Process a location update from a mobile node.
   * This should be called whenever a new location is received.
   */
  async onLocationUpdate(update: LocationUpdate): Promise<void> {
    if (!this.trigger.enabled || !this.eventHandler) {
      return;
    }

    // Update last known location
    this.trigger.lastKnownLocation = {
      lat: update.lat,
      lng: update.lng,
      accuracy: update.accuracy,
      timestamp: update.timestamp,
    };

    // Check each geofence
    for (const geofence of this.trigger.config.geofences) {
      const wasInside = this.trigger.currentGeofences.has(geofence.id);
      const isInside = isInsideGeofence(update.lat, update.lng, geofence);

      if (isInside && !wasInside) {
        // Entered geofence
        this.trigger.currentGeofences.add(geofence.id);

        if (geofence.triggerOnEnter !== false) {
          await this.fireEvent({
            type: "location:arrived",
            geofenceId: geofence.id,
            geofenceName: geofence.name,
            lat: update.lat,
            lng: update.lng,
            timestamp: update.timestamp,
          });
        }
      } else if (!isInside && wasInside) {
        // Exited geofence
        this.trigger.currentGeofences.delete(geofence.id);

        if (geofence.triggerOnExit !== false) {
          await this.fireEvent({
            type: "location:departed",
            geofenceId: geofence.id,
            geofenceName: geofence.name,
            lat: update.lat,
            lng: update.lng,
            timestamp: update.timestamp,
          });
        }
      }
    }
  }

  private async fireEvent(event: LocationTriggerEvent): Promise<void> {
    this.trigger.lastFired = new Date();
    this.trigger.fireCount++;

    if (this.eventHandler) {
      await this.eventHandler(event);
    }
  }

  // --------------------------------------------------------------------------
  // Geofence Management
  // --------------------------------------------------------------------------

  addGeofence(geofence: GeofenceConfig): void {
    // Check if already exists
    const existingIndex = this.trigger.config.geofences.findIndex(
      (g) => g.id === geofence.id,
    );

    if (existingIndex >= 0) {
      // Update existing
      this.trigger.config.geofences[existingIndex] = geofence;
    } else {
      // Add new
      this.trigger.config.geofences.push(geofence);
    }

    // Check if currently inside (if we have a location)
    if (this.trigger.lastKnownLocation) {
      const isInside = isInsideGeofence(
        this.trigger.lastKnownLocation.lat,
        this.trigger.lastKnownLocation.lng,
        geofence,
      );
      if (isInside) {
        this.trigger.currentGeofences.add(geofence.id);
      }
    }
  }

  removeGeofence(geofenceId: string): void {
    this.trigger.config.geofences = this.trigger.config.geofences.filter(
      (g) => g.id !== geofenceId,
    );
    this.trigger.currentGeofences.delete(geofenceId);
  }

  getGeofence(geofenceId: string): GeofenceConfig | undefined {
    return this.trigger.config.geofences.find((g) => g.id === geofenceId);
  }

  listGeofences(): GeofenceConfig[] {
    return [...this.trigger.config.geofences];
  }

  // --------------------------------------------------------------------------
  // Configuration
  // --------------------------------------------------------------------------

  updateConfig(config: Partial<LocationTriggerConfig>): void {
    if (config.geofences) {
      this.trigger.config.geofences = config.geofences;
      // Recalculate current geofences
      this.recalculateCurrentGeofences();
    }

    if (config.enabled !== undefined) {
      this.trigger.enabled = config.enabled;
      if (!config.enabled) {
        this.stop();
      } else if (this.eventHandler) {
        this.start(this.eventHandler);
      }
    }
  }

  setEnabled(enabled: boolean): void {
    this.updateConfig({ enabled });
  }

  private recalculateCurrentGeofences(): void {
    if (!this.trigger.lastKnownLocation) {
      this.trigger.currentGeofences.clear();
      return;
    }

    const { lat, lng } = this.trigger.lastKnownLocation;
    this.trigger.currentGeofences.clear();

    for (const geofence of this.trigger.config.geofences) {
      if (isInsideGeofence(lat, lng, geofence)) {
        this.trigger.currentGeofences.add(geofence.id);
      }
    }
  }

  // --------------------------------------------------------------------------
  // Status
  // --------------------------------------------------------------------------

  getStatus(): {
    id: string;
    kind: string;
    status: string;
    enabled: boolean;
    config: LocationTriggerConfig;
    lastFired?: Date;
    fireCount: number;
    geofenceCount: number;
    currentGeofences: string[];
    lastKnownLocation?: {
      lat: number;
      lng: number;
      accuracy: number;
      timestamp: Date;
    };
  } {
    return {
      id: this.trigger.id,
      kind: this.trigger.kind,
      status: this.trigger.status,
      enabled: this.trigger.enabled,
      config: this.trigger.config,
      lastFired: this.trigger.lastFired,
      fireCount: this.trigger.fireCount,
      geofenceCount: this.trigger.config.geofences.length,
      currentGeofences: Array.from(this.trigger.currentGeofences),
      lastKnownLocation: this.trigger.lastKnownLocation,
    };
  }

  /**
   * Check if currently inside a specific geofence
   */
  isInsideGeofence(geofenceId: string): boolean {
    return this.trigger.currentGeofences.has(geofenceId);
  }

  /**
   * Get distance to a geofence from current location
   */
  getDistanceToGeofence(geofenceId: string): number | null {
    if (!this.trigger.lastKnownLocation) {
      return null;
    }

    const geofence = this.getGeofence(geofenceId);
    if (!geofence) {
      return null;
    }

    return haversineDistance(
      this.trigger.lastKnownLocation.lat,
      this.trigger.lastKnownLocation.lng,
      geofence.lat,
      geofence.lng,
    );
  }
}

// ============================================================================
// Geofence Presets
// ============================================================================

export const COMMON_GEOFENCES = {
  /**
   * Create a home geofence
   */
  home(lat: number, lng: number, name = "Home"): GeofenceConfig {
    return {
      id: "home",
      name,
      lat,
      lng,
      radiusMeters: 100,
      triggerOnEnter: true,
      triggerOnExit: true,
    };
  },

  /**
   * Create a work geofence
   */
  work(lat: number, lng: number, name = "Work"): GeofenceConfig {
    return {
      id: "work",
      name,
      lat,
      lng,
      radiusMeters: 150,
      triggerOnEnter: true,
      triggerOnExit: true,
    };
  },

  /**
   * Create a custom geofence
   */
  custom(
    id: string,
    name: string,
    lat: number,
    lng: number,
    radiusMeters: number,
  ): GeofenceConfig {
    return {
      id,
      name,
      lat,
      lng,
      radiusMeters,
      triggerOnEnter: true,
      triggerOnExit: true,
    };
  },
};
