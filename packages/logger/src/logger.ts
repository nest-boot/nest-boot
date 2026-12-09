import { RequestContext } from "@nest-boot/request-context";
import {
  Inject,
  Injectable,
  type LoggerService,
  Optional,
  Scope,
} from "@nestjs/common";
import { INQUIRER } from "@nestjs/core";
import type { Bindings, Level, Logger as PinoLogger } from "pino";
import pino from "pino";

import { BINDINGS, PINO_HTTP, PINO_LOGGER } from "./logger.constants.js";
import type { PinoHttpLogger } from "./types/pino-http-logger.type.js";

/**
 * Request-scoped structured logger built on top of pino.
 *
 * Implements the NestJS {@link LoggerService} interface. Each request
 * gets its own logger context via {@link RequestContext}, supporting
 * request-scoped bindings and automatic context propagation.
 */
@Injectable({ scope: Scope.TRANSIENT })
export class Logger implements LoggerService {
  /**
   * Configured pino-http middleware supplied by LoggerModule.
   * @internal
   */
  @Optional()
  @Inject(PINO_HTTP)
  private readonly loggerMiddleware?: PinoHttpLogger;

  /**
   * Current logging context name.
   * @internal
   */
  private context?: string;

  /**
   * Fallback pino logger when no request context is active.
   * @internal
   */
  private globalLogger?: PinoLogger;

  /**
   * Creates a new Logger instance.
   * @param parentClass - The parent class that owns this logger instance
   */
  constructor(@Inject(INQUIRER) private parentClass: object) {
    this.setContext(this.parentClass?.constructor?.name);
  }

  /**
   * Returns the current logger context name.
   * @returns Context label associated with this logger.
   */
  getContext(): string | undefined {
    return this.context;
  }

  /**
   * Sets the context name for this logger instance.
   * @param context - The context name (typically the class name)
   */
  setContext(context: string): void {
    this.context = context;
  }

  /**
   * Logs a message at the `trace` level.
   * @param message - Static log message.
   * @param context - Optional context label overriding the owning class name.
   */
  verbose(message: string, context?: string): void;
  /**
   * Logs a message at the `trace` level with structured bindings or an `Error`.
   * @param message - Static log message.
   * @param bindings - Structured key-value bindings or `Error` instance to serialize.
   * @param context - Optional context label overriding the owning class name.
   */
  verbose(
    message: string,
    bindings: Bindings | Error | undefined,
    context?: string,
  ): void;
  verbose(message: string, ...optionalParams: unknown[]): void {
    this.call("trace", message, ...optionalParams);
  }

  /**
   * Logs a message at the `debug` level.
   * @param message - Static log message.
   * @param context - Optional context label overriding the owning class name.
   */
  debug(message: string, context?: string): void;
  /**
   * Logs a message at the `debug` level with structured bindings or an `Error`.
   * @param message - Static log message.
   * @param bindings - Structured key-value bindings or `Error` instance to serialize.
   * @param context - Optional context label overriding the owning class name.
   */
  debug(
    message: string,
    bindings: Bindings | Error | undefined,
    context?: string,
  ): void;
  debug(message: string, ...optionalParams: unknown[]): void {
    this.call("debug", message, ...optionalParams);
  }

  /**
   * Logs a message at the `info` level.
   * @param message - Static log message.
   * @param context - Optional context label overriding the owning class name.
   */
  log(message: string, context?: string): void;
  /**
   * Logs a message at the `info` level with structured bindings or an `Error`.
   * @param message - Static log message.
   * @param bindings - Structured key-value bindings or `Error` instance to serialize.
   * @param context - Optional context label overriding the owning class name.
   */
  log(
    message: string,
    bindings: Bindings | Error | undefined,
    context?: string,
  ): void;
  log(message: string, ...optionalParams: unknown[]): void {
    this.call("info", message, ...optionalParams);
  }

  /**
   * Logs a message at the `warn` level.
   * @param message - Static log message.
   * @param context - Optional context label overriding the owning class name.
   */
  warn(message: string, context?: string): void;
  /**
   * Logs a message at the `warn` level with structured bindings or an `Error`.
   * @param message - Static log message.
   * @param bindings - Structured key-value bindings or `Error` instance to serialize.
   * @param context - Optional context label overriding the owning class name.
   */
  warn(
    message: string,
    bindings: Bindings | Error | undefined,
    context?: string,
  ): void;
  warn(message: string, ...optionalParams: unknown[]): void {
    this.call("warn", message, ...optionalParams);
  }

  /**
   * Logs a message or `Error` at the `error` level.
   * @param message - Log message or `Error` to serialize.
   * @param stackOrContext - Optional stack trace or context override.
   * @param contextOrStack - Optional context override or trailing stack trace.
   */
  error(
    message: string | Error,
    stackOrContext?: string,
    contextOrStack?: string,
  ): void;
  /**
   * Logs a message or `Error` at the `error` level with structured bindings or a cause `Error`.
   * @param message - Log message or `Error` to serialize.
   * @param bindingsOrError - Structured key-value bindings or `Error` instance to attach.
   * @param stackOrContext - Optional stack trace or context override.
   * @param contextOrStack - Optional context override or trailing stack trace.
   */
  error(
    message: string | Error,
    bindingsOrError: Bindings | Error | undefined,
    stackOrContext?: string,
    contextOrStack?: string,
  ): void;
  /**
   * Logs a message or `Error` at the `error` level with an explicit stack trace and bindings or `Error`.
   * @param message - Log message or `Error` to serialize.
   * @param stack - Optional stack trace string.
   * @param bindingsOrError - Structured key-value bindings or `Error` instance to attach.
   * @param context - Optional context label overriding the owning class name.
   */
  error(
    message: string | Error,
    stack: string | undefined,
    bindingsOrError: Bindings | Error | undefined,
    context?: string,
  ): void;
  error(message: string | Error, ...optionalParams: unknown[]): void {
    const params = optionalParams.filter((param) => param !== undefined);
    let stack: string | undefined;
    let context = this.context;
    const lastParam = params.at(-1);

    // A lone string remains a context override unless it looks like a stack.
    // Also accept Nest's stack-last form without treating it as the context.
    if (typeof lastParam === "string" && /\n\s+at\s/.test(lastParam)) {
      stack = params.pop() as string;
    }
    if (typeof params.at(-1) === "string") {
      context = params.pop() as string;
    }
    if (stack === undefined && typeof params.at(-1) === "string") {
      stack = params.pop() as string;
    } else if (stack === undefined && typeof params[0] === "string") {
      stack = params.shift() as string;
    }

    const data = params[0];
    const bindings: Bindings =
      data instanceof Error
        ? { err: data }
        : typeof data === "object" && data !== null
          ? { ...data }
          : {};
    if (message instanceof Error) {
      bindings.err = message;
    }
    if (stack !== undefined) {
      bindings.stack = stack;
    }

    this.call(
      "error",
      message instanceof Error ? message.message : message,
      bindings,
      context,
    );
  }

  /**
   * Merges additional bindings into the current request's log context.
   * @param bindings - Key-value pairs to add to log output
   */
  assign(bindings: Bindings): void {
    RequestContext.set(BINDINGS, {
      ...(RequestContext.get<Bindings>(BINDINGS) ?? {}),
      ...bindings,
    });
  }

  /**
   * Gets the current pino logger from request context or falls back to global.
   * @returns Pino instance bound to the current request or configured fallback.
   * @internal
   */
  private get pinoLogger(): PinoLogger {
    let pinoLogger: PinoLogger | undefined;

    try {
      pinoLogger = RequestContext.get<PinoLogger>(PINO_LOGGER);
    } catch {
      //
    }

    if (typeof pinoLogger === "undefined") {
      return (
        this.loggerMiddleware?.logger ??
        this.globalLogger ??
        (this.globalLogger = pino())
      );
    }

    return pinoLogger;
  }

  /**
   * Dispatches a log message at the given level.
   * @param level - Logging severity for the message.
   * @param message - Message to log.
   * @param optionalParams - Additional logging arguments.
   * @internal
   */
  private call(
    level: Level,
    message: string,
    ...optionalParams: unknown[]
  ): void {
    let bindings: Bindings = {};

    try {
      bindings = RequestContext.get<Bindings>(BINDINGS) ?? {};
    } catch {
      //
    }

    let context = this.context;
    const params = optionalParams.filter((param) => param !== undefined);

    if (params.length !== 0) {
      const lastOptionalParam = params[params.length - 1];
      if (typeof lastOptionalParam === "string") {
        context = lastOptionalParam;
      }

      const firstParam = params[0];
      if (firstParam instanceof Error) {
        bindings = { ...bindings, err: firstParam };
      } else if (typeof firstParam === "object" && firstParam !== null) {
        bindings = { ...bindings, ...firstParam };
      }
    }

    bindings = { ...bindings, context };

    this.pinoLogger[level](bindings, message);
  }
}
