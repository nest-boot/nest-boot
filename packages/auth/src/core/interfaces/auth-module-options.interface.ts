import type { AuthModuleApiKeyOptions } from "../../api-key/interfaces/auth-module-api-key-options.interface.js";
import type { OAuthResourceOptions } from "../../oauth-provider/interfaces/oauth-resource-options.interface.js";
import type {
  DEFAULT_WORKSPACE_PERMISSIONS,
  DEFAULT_WORKSPACE_ROLES,
} from "../../workspace/constants/workspace.constants.js";
import type { AuthModuleWorkspaceOptions } from "../../workspace/interfaces/auth-module-workspace-options.interface.js";
import type {
  DEFAULT_USER_PERMISSIONS,
  DEFAULT_USER_ROLES,
} from "../constants/user.constants.js";
import type { AuthMaybePromise } from "../types/auth-maybe-promise.type.js";
import type { AuthModuleProvider } from "../types/auth-module-provider.type.js";
import type { BuildAbilityCallback } from "../types/build-ability-callback.type.js";
import type { AuthFeatureOptions } from "./auth-feature-options.interface.js";
import type { AuthModuleAccountOptions } from "./auth-module-account-options.interface.js";
import type { AuthModuleEmailAndPasswordOptions } from "./auth-module-email-and-password-options.interface.js";
import type { AuthModuleEmailVerificationOptions } from "./auth-module-email-verification-options.interface.js";
import type { AuthModuleMiddlewareOptions } from "./auth-module-middleware-options.interface.js";
import type { AuthModuleSessionOptions } from "./auth-module-session-options.interface.js";
import type { AuthModuleUserOptions } from "./auth-module-user-options.interface.js";

/** Configuration options for the AuthModule. */
export interface AuthModuleOptions<
  UserPermission extends string = string,
  WorkspacePermission extends string = string,
  UserRole extends string = string,
  WorkspaceRole extends string = string,
> {
  /** Application name used by authentication flows. */
  appName?: string;
  /** Public origin, or full URL matching the effective auth path, used to construct callbacks. */
  baseURL?: string;
  /** Relative auth API path. Defaults to `/auth` under a Nest prefix and `/api/auth` without one. */
  basePath?: string;
  /** Secret used for authentication signing and encryption. */
  secret?: string;
  /** Synchronously configures native CASL rules; use context.permissions to honor effective grants and credential ceilings. */
  buildAbility?: BuildAbilityCallback<
    NoInfer<UserPermission | (typeof DEFAULT_USER_PERMISSIONS)[number]>,
    NoInfer<
      WorkspacePermission | (typeof DEFAULT_WORKSPACE_PERMISSIONS)[number]
    >
  >;
  /** Origins permitted to initiate browser authentication requests. */
  trustedOrigins?:
    | string[]
    | ((request?: Request) => AuthMaybePromise<(string | null | undefined)[]>);

  /** OAuth account persistence and state-validation options. */
  account?: AuthModuleAccountOptions;
  /** Optional features selected at module registration. */
  features?: AuthFeatureOptions;

  /** Session lifecycle and Cookie cache options. */
  session?: AuthModuleSessionOptions;

  /** Email and password authentication options. */
  emailAndPassword?: AuthModuleEmailAndPasswordOptions;

  /** User lifecycle, roles, permissions, and authorization ability. */
  user?: AuthModuleUserOptions<
    UserPermission | (typeof DEFAULT_USER_PERMISSIONS)[number],
    UserRole | keyof typeof DEFAULT_USER_ROLES
  >;

  /** Email verification delivery and lifecycle options. */
  emailVerification?: AuthModuleEmailVerificationOptions;

  /** Workspace roles, permissions, and invitation settings. */
  workspace?: AuthModuleWorkspaceOptions<
    WorkspacePermission | (typeof DEFAULT_WORKSPACE_PERMISSIONS)[number],
    WorkspaceRole | keyof typeof DEFAULT_WORKSPACE_ROLES
  >;

  /** Issue OAuth access tokens for a workspace resource. */
  oauthProvider?: {
    /** Protected resource URLs or policies. Defaults to an empty list. Feature modules can add resources. */
    resources?: readonly (string | OAuthResourceOptions)[];
    /** Consent page. Defaults to /oauth/consent on APP_URL or the auth origin. */
    consentPage?: string;
    /** Only these workspace permissions can be delegated. */
    allowedPermissions: readonly NoInfer<WorkspacePermission>[];
    /** Permissions advertised in the initial challenge. */
    defaultPermissions?: readonly NoInfer<WorkspacePermission>[];
  };

  /** API-key prefix and permission defaults and grant limits. */
  apiKey?: AuthModuleApiKeyOptions<
    NoInfer<UserPermission | (typeof DEFAULT_USER_PERMISSIONS)[number]>,
    NoInfer<
      WorkspacePermission | (typeof DEFAULT_WORKSPACE_PERMISSIONS)[number]
    >
  >;

  /** Built-in social and custom OAuth providers, identified by `id`. */
  providers?: readonly AuthModuleProvider[];
  /** Middleware registration options. */
  middleware?: AuthModuleMiddlewareOptions;
}
