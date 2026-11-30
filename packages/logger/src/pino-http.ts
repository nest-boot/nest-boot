import createPinoHttp from "pino-http";

import type { LoggerModuleOptions } from "./types/logger-module-options.type.js";
import type { PinoHttpLogger } from "./types/pino-http-logger.type.js";

const pinoHttp = createPinoHttp as unknown as (
  options?: LoggerModuleOptions,
) => PinoHttpLogger;

export default pinoHttp;
