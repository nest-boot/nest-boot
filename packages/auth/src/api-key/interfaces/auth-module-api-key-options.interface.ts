import type { DEFAULT_SYSTEM_ACCOUNT_PERMISSIONS } from "../constants/system-account.constants.js";
import type { AuthModuleApiKeyScopeOptions } from "./auth-module-api-key-scope-options.interface.js";

/** Independent credential and permission defaults and ceilings for each API-key owner type. */
export interface AuthModuleApiKeyOptions<
  UserPermission extends string = string,
  WorkspacePermission extends string = string,
> {
  /** Machine credential defaults and ceilings; management APIs require `features.admin: true`. */
  system?: AuthModuleApiKeyScopeOptions<
    (typeof DEFAULT_SYSTEM_ACCOUNT_PERMISSIONS)[number]
  >;
  /** User keys may carry both user and workspace permissions, limited again by their owner's grants at use time. */
  user?: AuthModuleApiKeyScopeOptions<UserPermission | WorkspacePermission>;
  /** WorkspaceMember keys only carry workspace permissions; requires `features.workspace: true`. */
  workspace?: AuthModuleApiKeyScopeOptions<WorkspacePermission>;
}
