import { RequestContext } from "@nest-boot/request-context";

import { SystemApiKeyEntity } from "../../api-key/entities/system-api-key.entity.js";
import type { AuthAbility } from "../../common/auth.ability.js";
import { getCurrentAccessCredential } from "../../common/utils/get-current-access-credential.util.js";
import { isWorkspaceCredential } from "../../common/utils/is-workspace-credential.util.js";
import { resolveRequestPermissions } from "../../common/utils/resolve-request-permissions.util.js";
import { Workspace } from "../../workspace/entities/workspace.entity.js";
import type { WorkspaceMember } from "../../workspace/entities/workspace-member.entity.js";
import { resolveAuthWorkspace } from "../../workspace/utils/resolve-auth-workspace.util.js";
import { resolveRequestWorkspaceMember } from "../../workspace/utils/resolve-request-workspace-member.util.js";
import { SELECTED_WORKSPACE } from "../constants/auth.constants.js";
import { User } from "../entities/user.entity.js";
import type { AuthModuleOptions } from "../interfaces/auth-module-options.interface.js";
import { createAuthAbility } from "./create-auth-ability.util.js";

/**
 * Builds one ability from the current identity and credential-limited permission snapshot.
 * @param options - Authentication module configuration.
 * @param scope - Optional pre-resolved workspace and member scope to avoid redundant lookups.
 * @param scope.member - Active workspace member for the selected workspace, or `null`.
 * @param scope.workspace - Authenticated workspace scope, or `null`.
 * @returns Ability for the supplied identity and resolved request permissions.
 */
export function buildRequestAbility(
  options: AuthModuleOptions,
  scope?: {
    member: WorkspaceMember | null;
    workspace: Workspace | null;
  },
): AuthAbility {
  const credential = getCurrentAccessCredential();
  const memberKey = isWorkspaceCredential(credential);
  const user = memberKey ? null : (RequestContext.get(User) ?? null);
  const member =
    scope !== undefined
      ? scope.member
      : options.features?.workspace?.enabled === true
        ? resolveRequestWorkspaceMember()
        : null;
  const workspace =
    scope !== undefined
      ? scope.workspace
      : resolveAuthWorkspace(options, member);
  const permissions = resolveRequestPermissions(options);
  return createAuthAbility(
    {
      user,
      workspace,
      selectedWorkspace:
        options.features?.workspace?.enabled === true
          ? (RequestContext.get<Workspace | null>(SELECTED_WORKSPACE) ?? null)
          : null,
      member,
      userPermissions:
        user || credential instanceof SystemApiKeyEntity
          ? permissions.user
          : [],
      systemAccount:
        credential instanceof SystemApiKeyEntity
          ? credential.systemAccount?.unwrap()
          : undefined,
      workspacePermissions: workspace ? permissions.workspace : [],
    },
    options,
  );
}
