import createPinoHttp, { type Options } from "pino-http";

import type { PinoHttpLogger } from "./types/pino-http-logger.type.js";

const pinoHttp = createPinoHttp as unknown as (
  options?: Options,
) => PinoHttpLogger;

export default pinoHttp;
