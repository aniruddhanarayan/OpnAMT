/**
 * Autonomy Level Definitions and Policies
 *
 * Defines the behavior and restrictions for each autonomy level,
 * providing defense-in-depth for autonomous operations.
 */

import type {
  AutonomyLevel,
  ActionCategory,
  AutonomousTask,
  AutonomousTaskAction,
} from "../task-types.js";

// ============================================================================
// Autonomy Level Hierarchy
// ============================================================================

/**
 * Numeric ordering of autonomy levels (higher = more autonomous).
 */
export const AUTONOMY_LEVEL_ORDER: Record<AutonomyLevel, number> = {
  off: 0,
  notify: 1,
  suggest: 2,
  limited: 3,
  supervised: 4,
  autonomous: 5,
};

/**
 * Check if a level meets or exceeds a required level.
 */
export function meetsAutonomyLevel(current: AutonomyLevel, required: AutonomyLevel): boolean {
  return AUTONOMY_LEVEL_ORDER[current] >= AUTONOMY_LEVEL_ORDER[required];
}

/**
 * Get the effective autonomy level (minimum of global and task level).
 */
export function getEffectiveLevel(globalLevel: AutonomyLevel, taskLevel: AutonomyLevel): AutonomyLevel {
  const globalOrder = AUTONOMY_LEVEL_ORDER[globalLevel];
  const taskOrder = AUTONOMY_LEVEL_ORDER[taskLevel];
  const effectiveOrder = Math.min(globalOrder, taskOrder);
  return Object.entries(AUTONOMY_LEVEL_ORDER).find(([, order]) => order === effectiveOrder)?.[0] as AutonomyLevel;
}

// ============================================================================
// Default Action Category Policies
// ============================================================================

/**
 * Categories that are safe by default (can run without approval).
 */
export const SAFE_CATEGORIES: ActionCategory[] = [
  "calendar:read",
  "email:read",
  "memory:read",
  "notification:send",
];

/**
 * Categories that always require approval.
 */
export const SENSITIVE_CATEGORIES: ActionCategory[] = [
  "exec:elevated",
  "file:write",
  "email:send",
  "calendar:delete",
];

/**
 * Categories that require approval at lower autonomy levels.
 */
export const MODERATE_CATEGORIES: ActionCategory[] = [
  "calendar:create",
  "calendar:modify",
  "email:draft",
  "message:send",
  "exec:safe",
  "browser:navigate",
  "browser:interact",
  "memory:write",
  "file:read",
];

// ============================================================================
// Pre-Authorization Policy
// ============================================================================

export type PreAuthorizationPolicy = {
  /** Autonomy level this policy applies to */
  level: AutonomyLevel;
  /** Categories allowed without approval */
  allowedCategories: ActionCategory[];
  /** Categories explicitly denied */
  deniedCategories: ActionCategory[];
  /** Categories that require approval */
  requireApprovalFor: ActionCategory[];
  /** Approval timeout in milliseconds */
  approvalTimeoutMs: number;
  /** What to do when approval times out */
  fallbackAction: "deny" | "queue" | "notify";
};

/**
 * Default policies for each autonomy level.
 */
export const DEFAULT_POLICIES: Record<AutonomyLevel, PreAuthorizationPolicy> = {
  off: {
    level: "off",
    allowedCategories: [],
    deniedCategories: [...SAFE_CATEGORIES, ...MODERATE_CATEGORIES, ...SENSITIVE_CATEGORIES],
    requireApprovalFor: [],
    approvalTimeoutMs: 0,
    fallbackAction: "deny",
  },
  notify: {
    level: "notify",
    allowedCategories: ["notification:send"],
    deniedCategories: [...MODERATE_CATEGORIES, ...SENSITIVE_CATEGORIES],
    requireApprovalFor: [],
    approvalTimeoutMs: 0,
    fallbackAction: "deny",
  },
  suggest: {
    level: "suggest",
    allowedCategories: ["notification:send"],
    deniedCategories: [],
    requireApprovalFor: [...SAFE_CATEGORIES, ...MODERATE_CATEGORIES, ...SENSITIVE_CATEGORIES],
    approvalTimeoutMs: 300000, // 5 minutes
    fallbackAction: "notify",
  },
  limited: {
    level: "limited",
    allowedCategories: [...SAFE_CATEGORIES],
    deniedCategories: [],
    requireApprovalFor: [...MODERATE_CATEGORIES, ...SENSITIVE_CATEGORIES],
    approvalTimeoutMs: 120000, // 2 minutes
    fallbackAction: "notify",
  },
  supervised: {
    level: "supervised",
    allowedCategories: [...SAFE_CATEGORIES, ...MODERATE_CATEGORIES],
    deniedCategories: [],
    requireApprovalFor: [...SENSITIVE_CATEGORIES],
    approvalTimeoutMs: 60000, // 1 minute
    fallbackAction: "queue",
  },
  autonomous: {
    level: "autonomous",
    allowedCategories: [...SAFE_CATEGORIES, ...MODERATE_CATEGORIES, ...SENSITIVE_CATEGORIES],
    deniedCategories: [],
    requireApprovalFor: [],
    approvalTimeoutMs: 30000,
    fallbackAction: "queue",
  },
};

// ============================================================================
// Authorization Check
// ============================================================================

export type AuthorizationResult = {
  authorized: boolean;
  requiresApproval: boolean;
  reason?: string;
  policy?: PreAuthorizationPolicy;
  timeoutMs?: number;
  fallbackAction?: "deny" | "queue" | "notify";
};

/**
 * Check if an action is authorized under the current policy.
 */
export function checkAuthorization(
  task: AutonomousTask,
  globalLevel: AutonomyLevel,
  customPolicy?: Partial<PreAuthorizationPolicy>,
): AuthorizationResult {
  const effectiveLevel = getEffectiveLevel(globalLevel, task.autonomyLevel);
  const basePolicy = DEFAULT_POLICIES[effectiveLevel];

  // Merge custom policy with base
  const policy: PreAuthorizationPolicy = {
    ...basePolicy,
    ...customPolicy,
    allowedCategories: [
      ...basePolicy.allowedCategories,
      ...(customPolicy?.allowedCategories ?? []),
    ],
    deniedCategories: customPolicy?.deniedCategories ?? basePolicy.deniedCategories,
    requireApprovalFor: customPolicy?.requireApprovalFor ?? basePolicy.requireApprovalFor,
  };

  const category = task.actionCategory;

  // Check if globally disabled
  if (effectiveLevel === "off") {
    return {
      authorized: false,
      requiresApproval: false,
      reason: "Autonomy is disabled",
      policy,
    };
  }

  // Check explicit pre-authorization flag
  if (task.preAuthorized) {
    return {
      authorized: true,
      requiresApproval: false,
      reason: "Task is pre-authorized",
      policy,
    };
  }

  // Check category-based authorization
  if (category) {
    // Explicitly denied
    if (policy.deniedCategories.includes(category)) {
      return {
        authorized: false,
        requiresApproval: false,
        reason: `Category '${category}' is denied at level '${effectiveLevel}'`,
        policy,
      };
    }

    // Explicitly allowed
    if (policy.allowedCategories.includes(category)) {
      return {
        authorized: true,
        requiresApproval: false,
        reason: `Category '${category}' is allowed at level '${effectiveLevel}'`,
        policy,
      };
    }

    // Requires approval
    if (policy.requireApprovalFor.includes(category)) {
      return {
        authorized: false,
        requiresApproval: true,
        reason: `Category '${category}' requires approval at level '${effectiveLevel}'`,
        policy,
        timeoutMs: policy.approvalTimeoutMs,
        fallbackAction: policy.fallbackAction,
      };
    }
  }

  // Default: require approval for uncategorized actions at lower levels
  if (AUTONOMY_LEVEL_ORDER[effectiveLevel] < AUTONOMY_LEVEL_ORDER.supervised) {
    return {
      authorized: false,
      requiresApproval: true,
      reason: "Uncategorized action requires approval",
      policy,
      timeoutMs: policy.approvalTimeoutMs,
      fallbackAction: policy.fallbackAction,
    };
  }

  return {
    authorized: true,
    requiresApproval: false,
    reason: "Action allowed by default at autonomy level",
    policy,
  };
}

// ============================================================================
// Action Category Detection
// ============================================================================

/**
 * Infer action category from task action type.
 */
export function inferActionCategory(action: AutonomousTaskAction): ActionCategory | undefined {
  switch (action.kind) {
    case "notification":
      return "notification:send";
    case "agent_turn":
      return action.deliver ? "message:send" : undefined;
    case "tool_call":
      return inferToolCategory(action.tool);
    case "routine":
      return undefined; // Routines have their own authorization
    case "webhook":
      return "exec:safe";
    default:
      return undefined;
  }
}

/**
 * Infer category from tool name.
 */
function inferToolCategory(toolName: string): ActionCategory | undefined {
  const toolCategories: Record<string, ActionCategory> = {
    google_calendar: "calendar:read",
    google_gmail: "email:read",
    memory_search: "memory:read",
    memory_get: "memory:read",
    browser: "browser:navigate",
    exec: "exec:elevated",
    file_read: "file:read",
    file_write: "file:write",
  };

  return toolCategories[toolName];
}
