import {
  type ConfigurableModuleAsyncOptions,
  type DynamicModule,
  Module,
} from "@nestjs/common";

import { ConfigurableModuleClass } from "./auth.module-definition.js";
import { AuthCoreModule } from "./auth-core.module.js";
import {
  AUTH_RUNTIME_OPTIONS,
  AuthOptionsModule,
} from "./auth-options.module.js";
import {
  DEFAULT_USER_PERMISSIONS,
  DEFAULT_USER_ROLES,
} from "./core/constants/user.constants.js";
import type { AuthFeatureOptions } from "./core/interfaces/auth-feature-options.interface.js";
import type { AuthModuleOptions } from "./core/interfaces/auth-module-options.interface.js";
import { applyAuthFeatureOptions } from "./core/utils/apply-auth-feature-options.util.js";
import { authResolvers } from "./core/utils/auth-resolvers.util.js";
import {
  DEFAULT_WORKSPACE_PERMISSIONS,
  DEFAULT_WORKSPACE_ROLES,
} from "./workspace/constants/workspace.constants.js";

/**
 * Authentication module based on better-auth.
 *
 * Provides authentication services including session management, middleware registration,
 * and MikroORM-based persistence via the better-auth adapter.
 */
@Module({
  imports: [AuthCoreModule],
  exports: [AuthCoreModule],
})
export class AuthModule extends ConfigurableModuleClass {
  /**
   * Registers the AuthModule with the given options.
   * @param options - Configuration options including secret and middleware settings
   * @returns Dynamic module configuration
   */
  static override forRoot<
    const UserPermission extends string =
      (typeof DEFAULT_USER_PERMISSIONS)[number],
    const WorkspacePermission extends string =
      (typeof DEFAULT_WORKSPACE_PERMISSIONS)[number],
    const UserRole extends string = keyof typeof DEFAULT_USER_ROLES,
    const WorkspaceRole extends string = keyof typeof DEFAULT_WORKSPACE_ROLES,
  >(
    options: AuthModuleOptions<
      UserPermission,
      WorkspacePermission,
      UserRole,
      WorkspaceRole
    > = {},
  ): DynamicModule {
    return {
      ...super.forRoot(options as unknown as AuthModuleOptions),
      providers: authResolvers(options),
    };
  }

  /**
   * Registers the AuthModule asynchronously with factory functions.
   * @param options - Async configuration options
   * @returns Dynamic module configuration
   */
  static override forRootAsync<
    const UserPermission extends string =
      (typeof DEFAULT_USER_PERMISSIONS)[number],
    const WorkspacePermission extends string =
      (typeof DEFAULT_WORKSPACE_PERMISSIONS)[number],
    const UserRole extends string = keyof typeof DEFAULT_USER_ROLES,
    const WorkspaceRole extends string = keyof typeof DEFAULT_WORKSPACE_ROLES,
  >(
    options: ConfigurableModuleAsyncOptions<
      AuthModuleOptions<
        UserPermission,
        WorkspacePermission,
        UserRole,
        WorkspaceRole
      >
    > &
      AuthFeatureOptions,
  ): DynamicModule {
    const { admin, workspace, apiKey, ...asyncOptions } = options;
    const switches = { admin, workspace, apiKey };
    return {
      ...super.forRootAsync({
        imports: [
          AuthOptionsModule.registerAsync(
            asyncOptions as unknown as ConfigurableModuleAsyncOptions<AuthModuleOptions>,
          ),
        ],
        inject: [AUTH_RUNTIME_OPTIONS],
        useFactory: (raw: AuthModuleOptions) =>
          applyAuthFeatureOptions(raw, switches),
      }),
      providers: authResolvers(switches),
    };
  }
}
