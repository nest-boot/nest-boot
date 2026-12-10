import {
  type ConfigurableModuleAsyncOptions,
  type DynamicModule,
  Module,
} from "@nestjs/common";

import {
  type ASYNC_OPTIONS_TYPE,
  ConfigurableModuleClass,
  type OPTIONS_TYPE,
} from "./auth.module-definition.js";
import { AuthCoreModule } from "./auth-core.module.js";
import {
  DEFAULT_USER_PERMISSIONS,
  DEFAULT_USER_ROLES,
} from "./core/constants/user.constants.js";
import type { AuthModuleExtras } from "./core/interfaces/auth-module-extras.interface.js";
import type { AuthModuleOptions } from "./core/interfaces/auth-module-options.interface.js";
import {
  DEFAULT_WORKSPACE_PERMISSIONS,
  DEFAULT_WORKSPACE_ROLES,
} from "./workspace/constants/workspace.constants.js";

/**
 * Authentication module based on better-auth.
 *
 * Provides authentication services including session management, middleware registration,
 * and MikroORM-based persistence via the better-auth adapter. Optional features
 * (`admin`, `workspace`, `apiKey`) are registered synchronously via top-level `features`.
 */
@Module({
  imports: [AuthCoreModule],
  exports: [AuthCoreModule],
})
export class AuthModule extends ConfigurableModuleClass {
  /**
   * Registers the AuthModule with the given synchronous feature topology and runtime options.
   * @param options - Configuration options including `features`, secret, and middleware settings.
   * @returns Dynamic module configuration.
   */
  static override forRoot<
    const UserPermission extends string =
      (typeof DEFAULT_USER_PERMISSIONS)[number],
    const WorkspacePermission extends string =
      (typeof DEFAULT_WORKSPACE_PERMISSIONS)[number],
    const UserRole extends string = keyof typeof DEFAULT_USER_ROLES,
    const WorkspaceRole extends string = keyof typeof DEFAULT_WORKSPACE_ROLES,
  >(
    options: Omit<
      AuthModuleOptions<
        UserPermission,
        WorkspacePermission,
        UserRole,
        WorkspaceRole
      >,
      "features"
    > &
      AuthModuleExtras = {},
  ): DynamicModule {
    return super.forRoot(options as unknown as typeof OPTIONS_TYPE);
  }

  /**
   * Registers the AuthModule asynchronously with synchronous top-level `features` and factory runtime options.
   * @param options - Async configuration options with optional synchronous `features`.
   * @returns Dynamic module configuration.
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
    > &
      AuthModuleExtras,
  ): DynamicModule {
    return super.forRootAsync(options as unknown as typeof ASYNC_OPTIONS_TYPE);
  }
}
