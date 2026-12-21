import { RequestContext } from "@nest-boot/request-context";

import { SystemApiKeyEntity } from "../../api-key/entities/system-api-key.entity.js";
import { resolveApiKeyPermissionCatalog } from "../../api-key/utils/resolve-api-key-permission-catalog.util.js";
import { User } from "../../core/entities/user.entity.js";
import type { AuthModuleOptions } from "../../core/interfaces/auth-module-options.interface.js";
import { isOAuthGrant } from "../../oauth-provider/utils/is-oauth-grant.util.js";
import { resolveRequestWorkspaceMember } from "../../workspace/utils/resolve-request-workspace-member.util.js";
import { REQUEST_PERMISSIONS } from "../constants/resolve-request-permissions.constants.js";
import type { RequestPermissions } from "../interfaces/request-permissions.interface.js";
import { getCurrentAccessCredential } from "./get-current-access-credential.util.js";
import { intersectPermissions } from "./intersect-permissions.util.js";
import { isWorkspaceCredential } from "./is-workspace-credential.util.js";
import { resolveUserPermissions } from "./resolve-user-permissions.util.js";
import { resolveWorkspaceMemberPermissions } from "./resolve-workspace-member-permissions.util.js";

/**
 * Resolves one credential-limited permission snapshot per request identity.
 * @param options - Authentication module configuration.
 * @returns Effective user and workspace permissions, restricted by the active credential.
 * @internal
 */
export function resolveRequestPermissions(
  options: AuthModuleOptions,
): RequestPermissions {
  if (!RequestContext.isActive()) {
    return { user: [], workspace: [], apiKey: null };
  }
  const cached = RequestContext.get<{
    options: AuthModuleOptions;
    permissions: RequestPermissions;
  }>(REQUEST_PERMISSIONS);
  if (cached?.options === options) {
    return cached.permissions;
  }
  const user = RequestContext.get(User);
  const member =
    options.features?.workspace?.enabled === true
      ? resolveRequestWorkspaceMember()
      : null;
  const credential = getCurrentAccessCredential();
  const credentialPermissions = Array.isArray(credential?.permissions)
    ? credential.permissions
    : [];
  if (credential instanceof SystemApiKeyEntity) {
    const account = credential.systemAccount?.unwrap();
    const allowed = resolveApiKeyPermissionCatalog(
      options,
      "systemAccount",
    ).allowed;
    const grants = account?.enabled
      ? intersectPermissions(
          intersectPermissions(account.permissions, credentialPermissions),
          allowed,
        )
      : [];
    const permissions = Object.freeze({
      user: Object.freeze(grants),
      workspace: Object.freeze([] as string[]),
      apiKey: Object.freeze([...credentialPermissions]),
    });
    RequestContext.set(REQUEST_PERMISSIONS, { options, permissions });
    return permissions;
  }
  const memberKey = isWorkspaceCredential(credential);
  const unrestricted =
    !credential ||
    (!isOAuthGrant(credential) &&
      Array.isArray(credential.permissions) &&
      !credentialPermissions.length);
  const limit = (permissions: readonly string[]) =>
    unrestricted
      ? permissions
      : intersectPermissions(permissions, credentialPermissions);
  const permissions = Object.freeze({
    apiKey: unrestricted
      ? null
      : Object.freeze([...new Set(credentialPermissions)]),
    user: Object.freeze(
      user && !memberKey ? limit(resolveUserPermissions(options, user)) : [],
    ),
    workspace: Object.freeze(
      member ? limit(resolveWorkspaceMemberPermissions(options, member)) : [],
    ),
  });
  RequestContext.set(REQUEST_PERMISSIONS, { options, permissions });
  return permissions;
}
