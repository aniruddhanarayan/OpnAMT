/**
 * Notification System
 *
 * Proactive notification delivery with quiet hours and rate limiting.
 */

export {
  NotificationManager,
  getNotificationManager,
  resetNotificationManager,
  DEFAULT_NOTIFICATION_CONFIG,
  type NotificationConfig,
  type NotificationRequest,
  type NotificationResult,
  type NotificationCategory,
  type NotificationPriority,
  type NotificationSender,
} from "./notification-manager.js";
