import type { AuthModuleApiKeyOptions } from "../../api-key/interfaces/auth-module-api-key-options.interface.js";
import type {
  DEFAULT_WORKSPACE_PERMISSIONS,
  DEFAULT_WORKSPACE_ROLES,
} from "../../workspace/constants/workspace.constants.js";
import type {
  DEFAULT_USER_PERMISSIONS,
  DEFAULT_USER_ROLES,
} from "../constants/user.constants.js";
import type { AuthModuleRoles } from "../types/auth-module-roles.type.js";
import type { PermissionName } from "../types/permission-name.type.js";

interface RoleOptions<Permission extends string, Role extends string> {
  /** Additional permissions and grants extend the built-in catalog. */
  permissions?: readonly (Permission &
    (string extends Permission ? unknown : PermissionName<Permission>))[];
  roles?: Partial<AuthModuleRoles<NoInfer<Permission>, Role>>;
  defaultRole?: NoInfer<Role>;
}

/** Static capabilities and authorization catalogs selected at root registration. */
export interface AuthFeatureOptions<
  UserPermission extends string = string,
  WorkspacePermission extends string = string,
  UserRole extends string = string,
  WorkspaceRole extends string = string,
> {
  /** User identity is always enabled. */
  user?: RoleOptions<
    UserPermission | (typeof DEFAULT_USER_PERMISSIONS)[number],
    UserRole | keyof typeof DEFAULT_USER_ROLES
  > & {
    adminRoles?: readonly NoInfer<UserRole | keyof typeof DEFAULT_USER_ROLES>[];
  };
  admin?: { enabled: boolean };
  workspace?: RoleOptions<
    WorkspacePermission | (typeof DEFAULT_WORKSPACE_PERMISSIONS)[number],
    WorkspaceRole | keyof typeof DEFAULT_WORKSPACE_ROLES
  > & {
    enabled: boolean;
    creatorRole?: NoInfer<WorkspaceRole | keyof typeof DEFAULT_WORKSPACE_ROLES>;
  };
  apiKey?: AuthModuleApiKeyOptions<
    NoInfer<UserPermission | (typeof DEFAULT_USER_PERMISSIONS)[number]>,
    NoInfer<
      WorkspacePermission | (typeof DEFAULT_WORKSPACE_PERMISSIONS)[number]
    >
  >;
  /** Workspace permissions available for OAuth delegation and the initial challenge. */
  oauthProvider?:
    | { enabled: false; allowedPermissions?: never }
    | {
        enabled: boolean;
        allowedPermissions: readonly NoInfer<
          WorkspacePermission | (typeof DEFAULT_WORKSPACE_PERMISSIONS)[number]
        >[];
        defaultPermissions?: readonly NoInfer<
          WorkspacePermission | (typeof DEFAULT_WORKSPACE_PERMISSIONS)[number]
        >[];
      };
}
