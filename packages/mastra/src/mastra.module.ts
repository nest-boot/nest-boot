import { type DynamicModule, Module } from "@nestjs/common";

import {
  ConfigurableModuleClass,
  type OPTIONS_TYPE,
} from "./mastra.module-definition.js";
import { MastraCoreModule } from "./mastra-core.module.js";
import type { MastraModuleAsyncOptions } from "./types/mastra-module-async-options.type.js";

/**
 * NestJS-native Mastra module.
 *
 * Runs in headless mode by default (sharing a single `Mastra` instance and
 * automatically discovering all singleton `BaseAgent` / `Agent` and
 * `BaseWorkflow` / `Workflow` providers). When `server` is enabled via `forRoot`
 * or `forRootAsync`, mounts a dynamic `MastraController` at `server.prefix`
 * (defaulting to `/api/mastra`) and bundled Mastra Studio at `${prefix}/studio`.
 */
@Module({
  imports: [MastraCoreModule],
  exports: [MastraCoreModule],
})
export class MastraModule extends ConfigurableModuleClass {
  /**
   * Configures `MastraModule` synchronously. Headless unless `options.server` is
   * enabled (`true` or an options object with `enabled !== false`).
   * @param options - Synchronous Mastra module options
   * @returns Configured dynamic module
   */
  static override forRoot(options: typeof OPTIONS_TYPE): DynamicModule {
    return super.forRoot(options);
  }

  /**
   * Configures `MastraModule` asynchronously. Headless unless the resolved
   * options enable `server` (`true` or an options object with `enabled !== false`).
   * @param options - Asynchronous Mastra module options
   * @returns Configured dynamic module
   */
  static override forRootAsync(
    options: MastraModuleAsyncOptions,
  ): DynamicModule {
    return super.forRootAsync(options);
  }
}
