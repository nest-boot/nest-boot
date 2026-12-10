import { Module } from "@nestjs/common";

import { ConfigurableModuleClass } from "./logger.module-definition.js";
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
export class LoggerModule extends ConfigurableModuleClass {}
