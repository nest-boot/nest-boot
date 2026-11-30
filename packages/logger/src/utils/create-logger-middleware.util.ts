import pinoHttp from "../pino-http.js";
import type { LoggerModuleOptions } from "../types/logger-module-options.type.js";
import type { PinoHttpLogger } from "../types/pino-http-logger.type.js";
import { createLoggerOptions } from "./create-logger-options.util.js";

/**
 * Returns pino HTTP middleware configured for request logging.
 * @param options - Configuration for this operation.
 * @returns Pino HTTP middleware configured for request logging.
 */
export function createLoggerMiddleware(
  options?: LoggerModuleOptions,
): PinoHttpLogger {
  return pinoHttp(createLoggerOptions(options));
}
