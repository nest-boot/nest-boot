import type { AuthModuleOptions } from "../../core/interfaces/auth-module-options.interface.js";
import { isAuthPermissionEnabled } from "../../core/utils/is-auth-permission-enabled.util.js";
import { resolveAuthPermissions } from "../../core/utils/resolve-auth-permissions.util.js";
import { DEFAULT_WORKSPACE_ROLE } from "../../workspace/constants/workspace.constants.js";
import type { WorkspaceMember } from "../../workspace/entities/workspace-member.entity.js";
import { resolveAuthCatalog } from "./resolve-auth-catalog.util.js";

/**
 * Resolves a member's grants independently of the requesting credential.
 * @param options - Authentication module configuration.
 * @param member - The workspace membership to inspect or change.
 * @returns Effective permissions from the member's roles and direct grants.
 * @internal
 */
export function resolveWorkspaceMemberPermissions(
  options: AuthModuleOptions,
  member: WorkspaceMember,
): string[] {
  return resolveAuthPermissions(
    member.roles ?? [
      options.features?.workspace?.defaultRole ?? DEFAULT_WORKSPACE_ROLE,
    ],
    member.permissions ?? [],
    resolveAuthCatalog(options, "workspace").roles,
  ).filter((permission) =>
    isAuthPermissionEnabled(options, "workspace", permission),
  );
}
