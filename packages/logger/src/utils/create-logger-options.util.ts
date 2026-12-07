import { randomUUID } from "node:crypto";

import type { ConfigService } from "@nest-boot/config";
import { RequestContext } from "@nest-boot/request-context";
import type { Options } from "pino-http";

import { BINDINGS } from "../logger.constants.js";
import type { LoggerModuleOptions } from "../types/logger-module-options.type.js";

/**
 * Returns pino options merged with Nest Boot logging defaults.
 * @param options - Configuration for this operation.
 * @param configService - Nest Boot ConfigService instance.
 * @returns Pino options merged with Nest Boot logging defaults.
 */
export function createLoggerOptions(
  options: LoggerModuleOptions | undefined,
  configService: ConfigService,
): Options {
  const {
    autoLogging,
    enabled,
    formatters,
    genReqId,
    redact,
    serializers,
    stream,
    timestamp,
  } = options ?? {};

  return {
    autoLogging: autoLogging ?? {
      ignore: (req) =>
        configService.get<string>("NODE_ENV") !== "production" &&
        req.headers["x-logging"] === "false",
    },
    enabled,
    formatters,
    redact: redact ?? ["req.headers.authorization", "req.headers.cookie"],
    serializers,
    stream,
    timestamp,
    genReqId: genReqId ?? (() => RequestContext.id ?? randomUUID()),
    customReceivedMessage: () => "request received",
    customProps: () =>
      RequestContext.isActive() ? (RequestContext.get(BINDINGS) ?? {}) : {},
  };
}
