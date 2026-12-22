/** Platform operations available to independent system accounts. */
export const DEFAULT_SYSTEM_ACCOUNT_PERMISSIONS = [
  "admin.user:read",
  "admin.user:update",
  "admin.user:delete",
  "admin.workspace:read",
  "admin.workspace:update",
  "admin.workspace:delete",
] as const;
