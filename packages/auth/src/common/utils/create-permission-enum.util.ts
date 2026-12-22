import type { GraphQLEnumValueConfigMap } from "graphql";

const BUILTIN_PERMISSION_DESCRIPTIONS: Readonly<Record<string, string>> = {
  offline_access:
    "Allows refreshing OAuth tokens without an active browser session.",
  "admin.user:create": "Allows creating new platform user accounts.",
  "admin.user:read": "Allows reading platform user accounts and profiles.",
  "admin.user:set-roles":
    "Allows assigning and modifying platform roles on user accounts.",
  "admin.user:set-permissions":
    "Allows granting and revoking explicit platform permissions on user accounts.",
  "admin.user:ban": "Allows banning and unbanning platform user accounts.",
  "admin.user:impersonate":
    "Allows impersonating non-administrator user sessions.",
  "admin.user:impersonate-admin":
    "Allows impersonating administrator user sessions.",
  "admin.user:delete": "Allows permanently deleting platform user accounts.",
  "admin.user:set-password":
    "Allows setting or resetting another user's password.",
  "admin.user:set-email":
    "Allows changing another user's email address and verification status.",
  "admin.user:update": "Allows updating platform user profile fields.",
  "admin.session:read": "Allows listing and inspecting user sessions.",
  "admin.session:revoke":
    "Allows revoking active sessions belonging to other users.",
  "user-api-key:read": "Allows listing and reading your own API keys.",
  "user-api-key:write":
    "Allows creating, updating, and revoking your own API keys.",
  "workspace:create": "Allows creating new workspaces.",
  "admin.workspace:read": "Allows reading any workspace across the platform.",
  "admin.workspace:update":
    "Allows updating any workspace across the platform.",
  "admin.workspace:delete":
    "Allows permanently deleting any workspace across the platform.",
  "admin.system-account:read":
    "Allows listing and reading platform system accounts.",
  "admin.system-account:write":
    "Allows creating, updating, and deleting platform system accounts.",
  "admin.system-account-api-key:read":
    "Allows listing and reading system-account API keys.",
  "admin.system-account-api-key:write":
    "Allows creating, updating, and revoking system-account API keys.",
  "workspace:read":
    "Allows reading the current workspace's profile and metadata.",
  "workspace:update":
    "Allows updating the current workspace's settings and configuration.",
  "workspace:delete": "Allows permanently deleting the current workspace.",
  "workspace-member:read":
    "Allows listing and reading members in the current workspace.",
  "workspace-member:write":
    "Allows adding, updating, and removing members in the current workspace.",
  "workspace-member:set-roles":
    "Allows assigning and modifying workspace roles on members.",
  "workspace-member:set-permissions":
    "Allows granting and revoking explicit workspace permissions on members.",
  "workspace-member:invite":
    "Allows creating and canceling workspace member invitations.",
  "workspace-service-account:read":
    "Allows reading service-account members in the current workspace.",
  "workspace-service-account:write":
    "Allows creating, updating, and deleting service-account members in the current workspace.",
  "workspace-api-key:read":
    "Allows listing and reading workspace-scoped API keys.",
  "workspace-api-key:write":
    "Allows creating, updating, and revoking workspace-scoped API keys.",
};

/**
 * Builds GraphQL names while preserving the original permission values.
 * @param permissions - Permission names to apply.
 * @returns GraphQL enum values mapped to the configured permission names.
 * @throws {Error} If two permissions produce the same GraphQL name.
 */
export function createPermissionEnum(
  permissions: readonly string[],
): GraphQLEnumValueConfigMap {
  const values: Record<string, { value: string; description: string }> = {};
  for (const permission of permissions) {
    const name = permission
      .replaceAll(/[.:]/gu, "__")
      .replaceAll("-", "_")
      .toUpperCase();
    if (Object.hasOwn(values, name) && values[name].value !== permission) {
      throw new Error(
        `Permission enum collision: "${values[name].value}" and "${permission}" both map to "${name}"`,
      );
    }
    values[name] = {
      value: permission,
      description:
        BUILTIN_PERMISSION_DESCRIPTIONS[permission] ??
        `Grants the \`${permission}\` permission.`,
    };
  }
  return values;
}
