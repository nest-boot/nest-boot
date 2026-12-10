import type { AuthModuleApiKeyOptions } from "../../api-key/interfaces/auth-module-api-key-options.interface.js";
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
import type { AuthFeaturesOptions } from "./auth-features-options.interface.js";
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
  /** Relative auth API path (default: `/auth`), following the NestJS global prefix. */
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

  /** Optional workspace lifecycle, roles, and invitation options. Enable via top-level `features.workspace`. */
  workspace?: AuthModuleWorkspaceOptions<
    WorkspacePermission | (typeof DEFAULT_WORKSPACE_PERMISSIONS)[number],
    WorkspaceRole | keyof typeof DEFAULT_WORKSPACE_ROLES
  >;

  /** API-key prefix and permission defaults and grant limits. Enable scopes via top-level `features.apiKey`. */
  apiKey?: AuthModuleApiKeyOptions<
    NoInfer<UserPermission | (typeof DEFAULT_USER_PERMISSIONS)[number]>,
    NoInfer<
      WorkspacePermission | (typeof DEFAULT_WORKSPACE_PERMISSIONS)[number]
    >
  >;

  /**
   * Internal resolved feature topology populated from top-level `features` extras.
   * Configure features at the top level of `AuthModule.forRoot` / `AuthModule.forRootAsync`.
   * @internal
   */
  readonly features?: AuthFeaturesOptions;

  /** Built-in social and custom OAuth providers, identified by `id`. */
  providers?: readonly AuthModuleProvider[];
  /** Middleware registration options. */
  middleware?: AuthModuleMiddlewareOptions;
}
