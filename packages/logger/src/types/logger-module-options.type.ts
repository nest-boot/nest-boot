import type { Options } from "pino-http";

/**
 * Logger options supported by {@link LoggerModule}.
 *
 * Pino is an implementation detail. Only the options needed to control HTTP
 * logging, request IDs, output, serialization, formatting, timestamps, depth
 * limiting, and redaction are part of the public API.
 */
export type LoggerModuleOptions = Pick<
  Options,
  | "autoLogging"
  | "enabled"
  | "formatters"
  | "genReqId"
  | "redact"
  | "serializers"
  | "stream"
  | "timestamp"
> & {
  /**
   * Maximum nesting depth for serialized log objects and arrays.
   *
   * Follows Node.js `util.inspect` depth semantics: `0` collapses top-level
   * non-empty objects and arrays, `1` expands one level, and so on. Clamped to
   * `[0, 10]`.
   * @default 5
   */
  depth?: number;
};
