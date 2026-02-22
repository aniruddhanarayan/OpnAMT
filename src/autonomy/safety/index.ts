/**
 * Safety Module
 *
 * Authorization, pre-authorization, and audit logging for autonomous operations.
 */

export {
  checkAuthorization,
  createPreAuthPolicy,
  mergePreAuthPolicies,
  isActionPreAuthorized,
  requiresApproval,
  DEFAULT_POLICIES,
  AUTONOMY_LEVEL_ORDER,
  type AuthorizationResult,
  type PreAuthorizationPolicy,
} from "./autonomy-levels.js";

export {
  AuditLog,
  getAuditLog,
  resetAuditLog,
  logTaskExecution,
  type AuditEntry,
  type AuditLogConfig,
  type AuditQueryOptions,
} from "./audit-log.js";
