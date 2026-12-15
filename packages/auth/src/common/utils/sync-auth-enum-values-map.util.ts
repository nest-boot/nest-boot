const BUILTIN_PERMISSION_DESCRIPTIONS: Readonly<Record<string, string>> = {
  offline_access:
    "Allows refreshing OAuth tokens without an active browser session.",
  "user:create": "Allows creating new platform user accounts.",
  "user:read": "Allows reading platform user accounts and profiles.",
  "user:set-roles":
    "Allows assigning and modifying platform roles on user accounts.",
  "user:set-permissions":
    "Allows granting and revoking explicit platform permissions on user accounts.",
  "user:ban": "Allows banning and unbanning platform user accounts.",
  "user:impersonate": "Allows impersonating non-administrator user sessions.",
  "user:impersonate-admin": "Allows impersonating administrator user sessions.",
  "user:delete": "Allows permanently deleting platform user accounts.",
  "user:set-password": "Allows setting or resetting another user's password.",
  "user:set-email":
    "Allows changing another user's email address and verification status.",
  "user:update": "Allows updating platform user profile fields.",
  "session:read": "Allows listing and inspecting user sessions.",
  "session:revoke": "Allows revoking active sessions belonging to other users.",
  "user-api-key:read":
    "Allows listing and reading user-scoped API keys across users.",
  "user-api-key:write":
    "Allows creating, updating, and revoking user-scoped API keys.",
  "workspace:create": "Allows creating new workspaces.",
  "workspace:read-any": "Allows reading any workspace across the platform.",
  "workspace:update-any": "Allows updating any workspace across the platform.",
  "workspace:delete-any":
    "Allows permanently deleting any workspace across the platform.",
  "system-account:read": "Allows listing and reading platform system accounts.",
  "system-account:write":
    "Allows creating, updating, and deleting platform system accounts.",
  "system-account-api-key:read":
    "Allows listing and reading system-account API keys.",
  "system-account-api-key:write":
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

const BUILTIN_USER_ROLE_DESCRIPTIONS: Readonly<Record<string, string>> = {
  admin:
    "Platform administrator role with full user, session, workspace, and system-account management privileges.",
  user: "Standard authenticated user role permitted to manage own account and create workspaces.",
};

const BUILTIN_WORKSPACE_ROLE_DESCRIPTIONS: Readonly<Record<string, string>> = {
  owner:
    "Workspace owner role with full control over the workspace, including deletion, members, service accounts, and API keys.",
  admin:
    "Workspace administrator role permitted to update workspace settings and manage members, invitations, and service accounts.",
  member:
    "Standard workspace member role permitted to collaborate within the workspace.",
};

const enumValuesMapRegistry = new WeakMap<
  Record<string, string>,
  Record<string, { description: string }>
>();

/**
 * Creates or updates the mutable GraphQL enum `valuesMap` for a dynamic role or permission enum.
 * @param target - Dynamic role or permission enum object mapped from GraphQL key to runtime value.
 * @param kind - Authorization enum category to describe.
 * @returns Mutable `valuesMap` object registered with `registerEnumType`.
 */
export function syncAuthEnumValuesMap(
  target: Record<string, string>,
  kind: "permission" | "user-role" | "workspace-role",
): Record<string, { description: string }> {
  let valuesMap = enumValuesMapRegistry.get(target);
  if (!valuesMap) {
    valuesMap = {};
    enumValuesMapRegistry.set(target, valuesMap);
  } else {
    for (const key of Object.keys(valuesMap)) {
      Reflect.deleteProperty(valuesMap, key);
    }
  }
  for (const [key, value] of Object.entries(target)) {
    let description: string;
    if (kind === "permission") {
      description =
        BUILTIN_PERMISSION_DESCRIPTIONS[value] ??
        `Grants the \`${value}\` permission.`;
    } else {
      const scope = kind === "user-role" ? "user" : "workspace";
      const catalog =
        scope === "user"
          ? BUILTIN_USER_ROLE_DESCRIPTIONS
          : BUILTIN_WORKSPACE_ROLE_DESCRIPTIONS;
      description = catalog[value] ?? `Assigns the \`${value}\` ${scope} role.`;
    }
    valuesMap[key] = { description };
  }
  return valuesMap;
}
