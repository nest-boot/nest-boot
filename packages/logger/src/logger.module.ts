import { type DynamicModule, Module } from "@nestjs/common";

import {
  ASYNC_OPTIONS_TYPE,
  ConfigurableModuleClass,
} from "./logger.module-definition.js";
import { LoggerCoreModule } from "./logger-core.module.js";

/**
 * Structured logging module powered by Pino.
 *
 * Provides request-scoped structured logging with automatic request correlation,
 * HTTP logging via pino-http, and a global logging interceptor.
 */
@Module({
  imports: [LoggerCoreModule],
  exports: [LoggerCoreModule],
})
export class LoggerModule extends ConfigurableModuleClass {
  /**
   * Registers the LoggerModule asynchronously with factory functions.
   * @param options - Async configuration options
   * @returns Dynamic module configuration
   */
  static override forRootAsync(
    options: typeof ASYNC_OPTIONS_TYPE,
  ): DynamicModule {
    return super.forRootAsync(options);
  }
}
