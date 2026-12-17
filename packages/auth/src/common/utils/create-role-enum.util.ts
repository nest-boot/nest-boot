import type { GraphQLEnumValueConfigMap } from "graphql";

import type { AuthModuleRoles } from "../../core/types/auth-module-roles.type.js";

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

/**
 * Builds role members with their original values and public descriptions.
 * @param roles - Roles available in this application.
 * @param scope - Role catalog to describe.
 * @returns Member configuration for the GraphQL enum.
 */
export function createRoleEnum(
  roles: AuthModuleRoles,
  scope: "user" | "workspace",
): GraphQLEnumValueConfigMap {
  const descriptions =
    scope === "user"
      ? BUILTIN_USER_ROLE_DESCRIPTIONS
      : BUILTIN_WORKSPACE_ROLE_DESCRIPTIONS;
  return Object.fromEntries(
    Object.keys(roles).map((role) => [
      role.replaceAll("-", "_").toUpperCase(),
      {
        value: role,
        description:
          descriptions[role] ?? `Assigns the \`${role}\` ${scope} role.`,
      },
    ]),
  );
}
