import type { QueueOptions } from "../interfaces/queue-options.interface.js";

/** Root configuration options for `QueueModule.forRoot` and `QueueModule.forRootAsync`. */
export type QueueModuleOptions = QueueOptions & {
  /**
   * Optional Redis connection URL (`redis://`, `rediss://`, or `memory://`),
   * overriding `REDIS_URL` from `ConfigService` when `connection` is omitted.
   */
  url?: string;
  /**
   * Whether to register queue health indicators,
   * defaulting to `true`.
   */
  healthCheck?: boolean;
};
