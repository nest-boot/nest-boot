import { type DynamicModule, Module } from "@nestjs/common";

import {
  ASYNC_OPTIONS_TYPE,
  ConfigurableModuleClass,
} from "./view.module-definition.js";
import { ViewCoreModule } from "./view-core.module.js";

/**
 * Template rendering module powered by LiquidJS.
 *
 * Provides a configured `Liquid` instance. Import the module directly
 * to use the default `views/` paths, or use {@link ViewModule.forRoot} and
 * {@link ViewModule.forRootAsync} to pass any LiquidJS options.
 */
@Module({ imports: [ViewCoreModule], exports: [ViewCoreModule] })
export class ViewModule extends ConfigurableModuleClass {
  /**
   * Registers the ViewModule asynchronously with factory functions.
   * @param options - Async configuration options
   * @returns Dynamic module configuration
   */
  static override forRootAsync(
    options: typeof ASYNC_OPTIONS_TYPE,
  ): DynamicModule {
    return super.forRootAsync(options);
  }
}
