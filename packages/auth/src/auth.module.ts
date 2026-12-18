import {
  type ConfigurableModuleAsyncOptions,
  type DynamicModule,
  Module,
} from "@nestjs/common";

import {
  ASYNC_OPTIONS_TYPE,
  ConfigurableModuleClass,
} from "./auth.module-definition.js";
import { AuthCoreModule } from "./auth-core.module.js";
import { AuthFeatureModule } from "./auth-feature.module.js";
import {
  DEFAULT_USER_PERMISSIONS,
  DEFAULT_USER_ROLES,
} from "./core/constants/user.constants.js";
import type { AuthFeatureOptions } from "./core/interfaces/auth-feature-options.interface.js";
import type { AuthModuleOptions } from "./core/interfaces/auth-module-options.interface.js";
import { OAUTH_RESOURCES } from "./oauth-provider/constants/oauth-provider.constants.js";
import type { OAuthResourceOptions } from "./oauth-provider/interfaces/oauth-resource-options.interface.js";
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
   * Adds protected resources to the application's OAuth provider.
   * @param options - Resource registrations for this feature.
   * @param options.oauthProvider - Additional OAuth resources.
   * @param options.oauthProvider.resources - Controller paths, public resource URLs or policies.
   * @returns A feature module registering resources and re-exporting the shared auth services.
   */
  static forFeature(options: {
    oauthProvider: { resources: readonly (string | OAuthResourceOptions)[] };
  }): DynamicModule {
    return {
      module: AuthFeatureModule,
      imports: [AuthModule],
      providers: [
        { provide: OAUTH_RESOURCES, useValue: options.oauthProvider.resources },
      ],
      exports: [AuthModule],
    };
  }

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
    return super.forRoot(options as unknown as AuthModuleOptions);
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
      Omit<
        AuthModuleOptions<
          UserPermission,
          WorkspacePermission,
          UserRole,
          WorkspaceRole
        >,
        "features"
      >
    > & {
      features?: AuthFeatureOptions<
        UserPermission,
        WorkspacePermission,
        UserRole,
        WorkspaceRole
      >;
    },
  ): DynamicModule {
    return super.forRootAsync(options as unknown as typeof ASYNC_OPTIONS_TYPE);
  }
}
