import { type DynamicModule, Module } from "@nestjs/common";

import {
  ASYNC_OPTIONS_TYPE,
  ConfigurableModuleClass,
  OPTIONS_TYPE,
} from "./validator.module-definition.js";
import { ValidatorCoreModule } from "./validator-core.module.js";

/**
 * Decorator-driven Zod validation module for NestJS DTOs.
 *
 * Registers the global Zod validation pipe via `APP_PIPE`. Import `ValidatorModule`
 * directly for default `ZodValidationException` responses, or use
 * {@link ValidatorModule.forRoot} and {@link ValidatorModule.forRootAsync}
 * to customize validation exceptions.
 */
@Module({
  imports: [ValidatorCoreModule],
  exports: [ValidatorCoreModule],
})
export class ValidatorModule extends ConfigurableModuleClass {
  /**
   * Registers the ValidatorModule with synchronous options.
   * @param options - Validation configuration options
   * @returns Dynamic module configuration
   */
  static override forRoot(options: typeof OPTIONS_TYPE): DynamicModule {
    return super.forRoot(options);
  }

  /**
   * Registers the ValidatorModule asynchronously with factory functions.
   * @param options - Async configuration options
   * @returns Dynamic module configuration
   */
  static override forRootAsync(
    options: typeof ASYNC_OPTIONS_TYPE,
  ): DynamicModule {
    return super.forRootAsync(options);
  }
}
