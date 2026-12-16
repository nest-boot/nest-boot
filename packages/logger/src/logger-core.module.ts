import { ConfigModule, ConfigService } from "@nest-boot/config";
import {
  REQUEST,
  RequestContextMiddlewareManager,
  RequestContextModule,
  RESPONSE,
} from "@nest-boot/request-context";
import { Inject, Module, type Provider } from "@nestjs/common";
import { APP_INTERCEPTOR } from "@nestjs/core";
import type { Request, Response } from "express";
import type { Options } from "pino-http";

import {
  MODULE_OPTIONS_TOKEN,
  PINO_HTTP,
  PINO_LOGGER,
} from "./logger.constants.js";
import { LoggingInterceptor } from "./logger.interceptor.js";
import { Logger } from "./logger.js";
import { BASE_MODULE_OPTIONS_TOKEN } from "./logger.module-definition.js";
import pinoHttp from "./pino-http.js";
import type { PinoHttpLogger } from "./types/pino-http-logger.type.js";
import { createLoggerOptions } from "./utils/create-logger-options.util.js";

const loggerOptionsProvider: Provider<Options> = {
  provide: MODULE_OPTIONS_TOKEN,
  inject: [{ token: BASE_MODULE_OPTIONS_TOKEN, optional: true }, ConfigService],
  useFactory: createLoggerOptions,
};

const pinoHttpProvider: Provider<PinoHttpLogger> = {
  provide: PINO_HTTP,
  inject: [MODULE_OPTIONS_TOKEN],
  useFactory: (options: Options) => pinoHttp(options),
};

/** Internal singleton core module providing structured Pino logging and request context correlation. */
@Module({
  imports: [ConfigModule, RequestContextModule],
  providers: [
    loggerOptionsProvider,
    pinoHttpProvider,
    Logger,
    {
      provide: APP_INTERCEPTOR,
      useClass: LoggingInterceptor,
    },
  ],
  exports: [Logger],
})
export class LoggerCoreModule {
  /**
   * Registers the configured Pino instance for each root context in this application.
   * @param requestContextMiddlewareManager - Application context middleware.
   * @param loggerMiddleware - Configured HTTP logger.
   */
  constructor(
    requestContextMiddlewareManager: RequestContextMiddlewareManager,
    @Inject(PINO_HTTP) loggerMiddleware: PinoHttpLogger,
  ) {
    requestContextMiddlewareManager.use("logger", async (ctx, next) => {
      const req = ctx.get<Request>(REQUEST);
      const res = ctx.get<Response>(RESPONSE);

      if (typeof req !== "undefined" && typeof res !== "undefined") {
        loggerMiddleware(req, res);
        ctx.set(
          PINO_LOGGER,
          req.log.child({ ctx: { id: ctx.id, type: ctx.type } }),
        );
      } else {
        ctx.set(
          PINO_LOGGER,
          loggerMiddleware.logger.child({
            ctx: { id: ctx.id, type: ctx.type },
          }),
        );
      }

      return await next();
    });
  }
}
