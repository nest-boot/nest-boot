import { randomUUID } from "node:crypto";

import type { ConfigService } from "@nest-boot/config";
import { RequestContext } from "@nest-boot/request-context";
import type { Options } from "pino-http";

import { BINDINGS } from "../logger.constants.js";
import type { LoggerModuleOptions } from "../types/logger-module-options.type.js";
import { createDepthStreamWrite } from "./create-depth-stream-write.util.js";
import { serializeRequest } from "./serialize-request.util.js";

export const DEFAULT_DEPTH = 5;

export const MAX_DEPTH = 10;

export const DEFAULT_REDACT: readonly string[] = [
  "req.headers.authorization",
  "req.headers.cookie",
  'req.headers["proxy-authorization"]',
  'req.headers["x-api-key"]',
  'req.headers["x-auth-token"]',
  'req.headers["x-access-token"]',
  'res.headers["set-cookie"]',
  "req.query.token",
  "req.query.access_token",
  "req.query.accessToken",
  "req.query.refresh_token",
  "req.query.refreshToken",
  "req.query.id_token",
  "req.query.idToken",
  "req.query.api_key",
  "req.query.apiKey",
  "req.query.secret",
  "req.query.client_secret",
  "req.query.clientSecret",
  "req.query.password",
  "req.query.code",
  "req.query.signature",
  'req.query["X-Amz-Signature"]',
  'req.query["X-Amz-Security-Token"]',
];

/**
 * Resolves and clamps the configured log depth to `[0, MAX_DEPTH]`.
 * @param depth - Optional user-supplied depth limit.
 * @returns Integer depth limit within `[0, MAX_DEPTH]`.
 */
function resolveDepth(depth: number | undefined): number {
  if (depth === undefined || Number.isNaN(depth)) {
    return DEFAULT_DEPTH;
  }
  if (depth >= MAX_DEPTH) {
    return MAX_DEPTH;
  }
  if (depth <= 0) {
    return 0;
  }
  return Math.trunc(depth);
}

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
    depth,
    enabled,
    formatters,
    genReqId,
    redact,
    serializers,
    stream,
    timestamp,
  } = options ?? {};

  const resolvedDepth = resolveDepth(depth);

  return {
    autoLogging: autoLogging ?? {
      ignore: (req) =>
        configService.get<string>("NODE_ENV") !== "production" &&
        req.headers["x-logging"] === "false",
    },
    depthLimit: Math.max(1, resolvedDepth),
    enabled,
    formatters,
    hooks: {
      streamWrite: createDepthStreamWrite(resolvedDepth),
    },
    redact: redact ?? [...DEFAULT_REDACT],
    serializers: {
      req: serializeRequest,
      ...serializers,
    },
    stream,
    timestamp,
    genReqId: genReqId ?? (() => RequestContext.id ?? randomUUID()),
    customReceivedMessage: () => "request received",
    customProps: () =>
      RequestContext.isActive() ? (RequestContext.get(BINDINGS) ?? {}) : {},
  };
}
