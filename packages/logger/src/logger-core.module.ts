import { ConfigModule, ConfigService } from "@nest-boot/config";
import {
  REQUEST,
  RequestContext,
  RequestContextModule,
  RESPONSE,
} from "@nest-boot/request-context";
import {
  Inject,
  Module,
  type OnModuleInit,
  Optional,
  type Provider,
} from "@nestjs/common";
import { APP_INTERCEPTOR } from "@nestjs/core";
import type { Request, Response } from "express";
import type { Options } from "pino-http";

import { PINO_HTTP, PINO_LOGGER } from "./logger.constants.js";
import { LoggingInterceptor } from "./logger.interceptor.js";
import { Logger } from "./logger.js";
import { MODULE_OPTIONS_TOKEN } from "./logger.module-definition.js";
import pinoHttp from "./pino-http.js";
import type { LoggerModuleOptions } from "./types/logger-module-options.type.js";
import type { PinoHttpLogger } from "./types/pino-http-logger.type.js";
import { createLoggerMiddleware } from "./utils/create-logger-middleware.util.js";
import { createLoggerOptions } from "./utils/create-logger-options.util.js";

const pinoHttpProvider: Provider<PinoHttpLogger> = {
  provide: PINO_HTTP,
  inject: [{ token: MODULE_OPTIONS_TOKEN, optional: true }, ConfigService],
  useFactory: (options?: LoggerModuleOptions) =>
    createLoggerMiddleware(options),
};

/** Internal singleton core module providing structured Pino logging and request context correlation. */
@Module({
  imports: [ConfigModule, RequestContextModule],
  providers: [
    pinoHttpProvider,
    Logger,
    {
      provide: APP_INTERCEPTOR,
      useClass: LoggingInterceptor,
    },
  ],
  exports: [Logger],
})
export class LoggerCoreModule implements OnModuleInit {
  /** Complete options passed to the internal pino-http implementation. */
  private readonly options: Options;

  /**
   * Configured pino-http middleware shared by all logger paths.
   * @internal
   */
  @Optional()
  @Inject(PINO_HTTP)
  private loggerMiddleware?: PinoHttpLogger;

  /**
   * Creates a new LoggerCoreModule instance.
   * @param options - Supported logger configuration options
   */
  constructor(
    @Optional()
    @Inject(MODULE_OPTIONS_TOKEN)
    options: LoggerModuleOptions = {},
  ) {
    this.options = createLoggerOptions(options);
  }

  /** Sets up the pino-http logger and registers it in the request context middleware. */
  onModuleInit(): void {
    const loggerMiddleware =
      this.loggerMiddleware ?? (this.loggerMiddleware = pinoHttp(this.options));
    const logger = loggerMiddleware.logger;

    RequestContext.registerMiddleware("logger", async (ctx, next) => {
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
          logger.child({
            ctx: { id: ctx.id, type: ctx.type },
          }),
        );
      }

      return await next();
    });
  }
}
