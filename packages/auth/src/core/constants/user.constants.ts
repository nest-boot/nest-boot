import type { AuthModuleRoles } from "../types/auth-module-roles.type.js";

/** Role assigned to users by default. */
export const DEFAULT_USER_ROLE = "user";

/** Minimum credential password length enforced by default. */
export const DEFAULT_MIN_PASSWORD_LENGTH = 8;

/** Maximum credential password length enforced by default. */
export const DEFAULT_MAX_PASSWORD_LENGTH = 128;

/** Roles classified as administrators by default. */
export const DEFAULT_USER_ADMIN_ROLES = ["admin"] as const;

/** Permissions available to the default user roles. */
export const DEFAULT_USER_PERMISSIONS = [
  "admin.user:create",
  "admin.user:read",
  "admin.user:set-roles",
  "admin.user:set-permissions",
  "admin.user:ban",
  "admin.user:impersonate",
  "admin.user:impersonate-admin",
  "admin.user:delete",
  "admin.user:set-password",
  "admin.user:set-email",
  "admin.user:update",
  "admin.session:read",
  "admin.session:revoke",
  "user-api-key:read",
  "user-api-key:write",
  "workspace:create",
  "admin.workspace:read",
  "admin.workspace:update",
  "admin.workspace:delete",
  "admin.system-account:read",
  "admin.system-account:write",
  "admin.system-account-api-key:read",
  "admin.system-account-api-key:write",
] as const;

/** Explicit default grants for user-scoped administration and workspace creation. */
export const DEFAULT_USER_ROLES = {
  /** Grants every default user permission. */
  admin: DEFAULT_USER_PERMISSIONS,
  /** Allows signed-in users to create workspaces, without user-administration grants. */
  user: ["workspace:create"],
} as const satisfies AuthModuleRoles;
