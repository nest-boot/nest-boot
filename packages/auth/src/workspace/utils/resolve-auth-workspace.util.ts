import { RequestContext } from "@nest-boot/request-context";

import { SystemApiKeyEntity } from "../../api-key/entities/system-api-key.entity.js";
import { getCurrentApiKey } from "../../api-key/utils/get-current-api-key.util.js";
import { resolveRequestPermissions } from "../../common/utils/resolve-request-permissions.util.js";
import { SELECTED_WORKSPACE } from "../../core/constants/auth.constants.js";
import type { AuthModuleOptions } from "../../core/interfaces/auth-module-options.interface.js";
import { Workspace } from "../entities/workspace.entity.js";
import type { WorkspaceMember } from "../entities/workspace-member.entity.js";
import { resolveRequestWorkspaceMember } from "./resolve-request-workspace-member.util.js";

/**
 * Resolves the authenticated workspace scope independently of the selected target.
 * @param options - Authentication configuration and credential grant ceilings.
 * @param resolvedMember - Optional pre-resolved active workspace member to avoid duplicate lookups.
 * @returns Selected workspace when backed by a valid member or system workspace grant.
 */
export function resolveAuthWorkspace(
  options: AuthModuleOptions,
  resolvedMember?: WorkspaceMember | null,
): Workspace | null {
  if (
    !RequestContext.isActive() ||
    options.features?.workspace?.enabled !== true
  ) {
    return null;
  }
  const workspace = RequestContext.get<Workspace | null>(SELECTED_WORKSPACE);
  if (!workspace) {
    return null;
  }
  const member =
    resolvedMember !== undefined
      ? resolvedMember
      : resolveRequestWorkspaceMember();
  if (member) {
    return workspace;
  }
  return getCurrentApiKey() instanceof SystemApiKeyEntity &&
    resolveRequestPermissions(options).user.some((permission) =>
      permission.startsWith("workspace:"),
    )
    ? workspace
    : null;
}
