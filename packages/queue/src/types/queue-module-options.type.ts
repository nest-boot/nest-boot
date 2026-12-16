import type { QueueOptions } from "../interfaces/queue-options.interface.js";

/** Root configuration options for `QueueModule.forRoot` and `QueueModule.forRootAsync`. */
export type QueueModuleOptions = QueueOptions & {
  /**
   * Whether to register queue health indicators,
   * defaulting to `true`.
   */
  healthCheck?: boolean;
};
