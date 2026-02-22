/**
 * Proactive Notification Manager
 *
 * Handles sending proactive notifications to users via configured channels.
 * Respects quiet hours, rate limits, and user preferences.
 */

import type { AutonomousTaskPriority } from "../task-types.js";

// ============================================================================
// Types
// ============================================================================

export type NotificationPriority = "critical" | "urgent" | "normal" | "low";

export type NotificationCategory = "reminder" | "alert" | "update" | "suggestion" | "confirmation";

export type ProactiveNotification = {
  id: string;
  category: NotificationCategory;
  priority: NotificationPriority;
  title?: string;
  message: string;
  actionRequired?: boolean;
  actions?: Array<{
    id: string;
    label: string;
    callback?: string;
  }>;
  expiresAtMs?: number;
  channel?: string;
  to?: string;
  metadata?: Record<string, unknown>;
};

export type NotificationResult = {
  sent: boolean;
  notificationId: string;
  channel?: string;
  to?: string;
  reason?: string;
  queuedForLater?: boolean;
};

export type NotificationPreferences = {
  enabled: boolean;
  defaultChannel?: string;
  defaultTo?: string;
  quietHours?: {
    enabled: boolean;
    start: string; // HH:MM
    end: string; // HH:MM
    timezone?: string;
    exceptUrgent?: boolean;
  };
  rateLimit?: {
    maxPerHour: number;
    maxPerDay: number;
  };
  categoryPreferences?: Record<NotificationCategory, {
    enabled: boolean;
    minPriority?: NotificationPriority;
    channels?: string[];
  }>;
};

// ============================================================================
// State
// ============================================================================

let preferences: NotificationPreferences = {
  enabled: true,
};

const recentNotifications: Array<{ id: string; ts: number }> = [];
const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;

// Delivery function - to be set by gateway integration
let deliverFn: ((notification: ProactiveNotification) => Promise<boolean>) | null = null;

// ============================================================================
// Configuration
// ============================================================================

/**
 * Configure notification preferences.
 */
export function configureNotifications(prefs: Partial<NotificationPreferences>): void {
  preferences = { ...preferences, ...prefs };
}

/**
 * Set the delivery function (called by gateway to integrate with channels).
 */
export function setNotificationDelivery(
  fn: (notification: ProactiveNotification) => Promise<boolean>,
): void {
  deliverFn = fn;
}

// ============================================================================
// Quiet Hours
// ============================================================================

/**
 * Check if current time is within quiet hours.
 */
function isQuietHours(timezone?: string): boolean {
  if (!preferences.quietHours?.enabled) {
    return false;
  }

  const { start, end, timezone: configTz } = preferences.quietHours;
  const tz = timezone ?? configTz ?? Intl.DateTimeFormat().resolvedOptions().timeZone;

  const now = new Date();
  const formatter = new Intl.DateTimeFormat("en-US", {
    timeZone: tz,
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });

  const currentTime = formatter.format(now);
  const [currentHour, currentMin] = currentTime.split(":").map(Number);
  const currentMinutes = currentHour * 60 + currentMin;

  const [startHour, startMin] = start.split(":").map(Number);
  const startMinutes = startHour * 60 + startMin;

  const [endHour, endMin] = end.split(":").map(Number);
  const endMinutes = endHour * 60 + endMin;

  // Handle overnight quiet hours (e.g., 22:00 - 07:00)
  if (startMinutes > endMinutes) {
    return currentMinutes >= startMinutes || currentMinutes < endMinutes;
  }

  return currentMinutes >= startMinutes && currentMinutes < endMinutes;
}

// ============================================================================
// Rate Limiting
// ============================================================================

/**
 * Check if rate limit allows sending.
 */
function checkRateLimit(): { allowed: boolean; reason?: string } {
  if (!preferences.rateLimit) {
    return { allowed: true };
  }

  const now = Date.now();
  const hourAgo = now - HOUR_MS;
  const dayAgo = now - DAY_MS;

  // Clean old entries
  while (recentNotifications.length > 0 && recentNotifications[0].ts < dayAgo) {
    recentNotifications.shift();
  }

  const hourCount = recentNotifications.filter((n) => n.ts >= hourAgo).length;
  const dayCount = recentNotifications.length;

  if (hourCount >= preferences.rateLimit.maxPerHour) {
    return { allowed: false, reason: `Hourly rate limit reached (${preferences.rateLimit.maxPerHour}/hour)` };
  }

  if (dayCount >= preferences.rateLimit.maxPerDay) {
    return { allowed: false, reason: `Daily rate limit reached (${preferences.rateLimit.maxPerDay}/day)` };
  }

  return { allowed: true };
}

/**
 * Record a sent notification for rate limiting.
 */
function recordNotification(id: string): void {
  recentNotifications.push({ id, ts: Date.now() });
}

// ============================================================================
// Priority Mapping
// ============================================================================

const PRIORITY_ORDER: Record<NotificationPriority, number> = {
  low: 1,
  normal: 2,
  urgent: 3,
  critical: 4,
};

function meetsPriority(actual: NotificationPriority, required: NotificationPriority): boolean {
  return PRIORITY_ORDER[actual] >= PRIORITY_ORDER[required];
}

/**
 * Map task priority to notification priority.
 */
export function mapTaskPriority(taskPriority: AutonomousTaskPriority): NotificationPriority {
  const mapping: Record<AutonomousTaskPriority, NotificationPriority> = {
    critical: "critical",
    high: "urgent",
    normal: "normal",
    low: "low",
    background: "low",
  };
  return mapping[taskPriority];
}

// ============================================================================
// Notification Sending
// ============================================================================

/**
 * Generate a unique notification ID.
 */
function generateNotificationId(): string {
  const timestamp = Date.now().toString(36);
  const random = Math.random().toString(36).slice(2, 8);
  return `notif_${timestamp}_${random}`;
}

/**
 * Send a proactive notification.
 */
export async function sendNotification(
  notification: Omit<ProactiveNotification, "id">,
): Promise<NotificationResult> {
  const id = generateNotificationId();
  const fullNotification: ProactiveNotification = { ...notification, id };

  // Check if notifications are enabled
  if (!preferences.enabled) {
    return { sent: false, notificationId: id, reason: "Notifications disabled" };
  }

  // Check category preferences
  const categoryPref = preferences.categoryPreferences?.[notification.category];
  if (categoryPref?.enabled === false) {
    return { sent: false, notificationId: id, reason: `Category '${notification.category}' disabled` };
  }

  // Check minimum priority for category
  if (categoryPref?.minPriority && !meetsPriority(notification.priority, categoryPref.minPriority)) {
    return {
      sent: false,
      notificationId: id,
      reason: `Priority '${notification.priority}' below minimum '${categoryPref.minPriority}' for category`,
    };
  }

  // Check quiet hours (unless urgent/critical)
  const bypassQuietHours =
    preferences.quietHours?.exceptUrgent &&
    (notification.priority === "urgent" || notification.priority === "critical");

  if (!bypassQuietHours && isQuietHours()) {
    return { sent: false, notificationId: id, reason: "Quiet hours active", queuedForLater: true };
  }

  // Check rate limit
  const rateCheck = checkRateLimit();
  if (!rateCheck.allowed) {
    return { sent: false, notificationId: id, reason: rateCheck.reason, queuedForLater: true };
  }

  // Determine channel and recipient
  const channel = notification.channel ?? categoryPref?.channels?.[0] ?? preferences.defaultChannel;
  const to = notification.to ?? preferences.defaultTo;

  if (!deliverFn) {
    return { sent: false, notificationId: id, reason: "No delivery function configured" };
  }

  // Attempt delivery
  try {
    const delivered = await deliverFn({
      ...fullNotification,
      channel,
      to,
    });

    if (delivered) {
      recordNotification(id);
      return { sent: true, notificationId: id, channel, to };
    } else {
      return { sent: false, notificationId: id, channel, to, reason: "Delivery failed" };
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return { sent: false, notificationId: id, channel, to, reason: `Delivery error: ${message}` };
  }
}

/**
 * Send a simple text notification.
 */
export async function notify(
  message: string,
  options?: {
    title?: string;
    priority?: NotificationPriority;
    category?: NotificationCategory;
    channel?: string;
    to?: string;
  },
): Promise<NotificationResult> {
  return sendNotification({
    category: options?.category ?? "update",
    priority: options?.priority ?? "normal",
    title: options?.title,
    message,
    channel: options?.channel,
    to: options?.to,
  });
}

/**
 * Send a reminder notification.
 */
export async function sendReminder(
  message: string,
  options?: {
    title?: string;
    priority?: NotificationPriority;
    channel?: string;
    to?: string;
    expiresAtMs?: number;
  },
): Promise<NotificationResult> {
  return sendNotification({
    category: "reminder",
    priority: options?.priority ?? "normal",
    title: options?.title ?? "Reminder",
    message,
    channel: options?.channel,
    to: options?.to,
    expiresAtMs: options?.expiresAtMs,
  });
}

/**
 * Send an alert notification.
 */
export async function sendAlert(
  message: string,
  options?: {
    title?: string;
    priority?: NotificationPriority;
    channel?: string;
    to?: string;
    actionRequired?: boolean;
  },
): Promise<NotificationResult> {
  return sendNotification({
    category: "alert",
    priority: options?.priority ?? "urgent",
    title: options?.title ?? "Alert",
    message,
    channel: options?.channel,
    to: options?.to,
    actionRequired: options?.actionRequired,
  });
}

// ============================================================================
// Statistics
// ============================================================================

/**
 * Get notification statistics.
 */
export function getNotificationStats(): NotificationStats {
  const now = Date.now();
  const hourAgo = now - HOUR_MS;
  const dayAgo = now - DAY_MS;

  const hourCount = recentNotifications.filter((n) => n.ts >= hourAgo).length;
  const dayCount = recentNotifications.filter((n) => n.ts >= dayAgo).length;

  return {
    sentLastHour: hourCount,
    sentLastDay: dayCount,
    rateLimitHour: preferences.rateLimit?.maxPerHour ?? Infinity,
    rateLimitDay: preferences.rateLimit?.maxPerDay ?? Infinity,
    quietHoursActive: isQuietHours(),
    enabled: preferences.enabled,
  };
}

export type NotificationStats = {
  sentLastHour: number;
  sentLastDay: number;
  rateLimitHour: number;
  rateLimitDay: number;
  quietHoursActive: boolean;
  enabled: boolean;
};
