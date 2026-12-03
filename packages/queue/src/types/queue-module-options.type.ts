import type { QueueOptions } from "./queue-options.type.js";

/** Root configuration options for `QueueModule.forRoot` and `QueueModule.forRootAsync`. */
export type QueueModuleOptions = QueueOptions & {
  /**
   * Whether to register queue health indicators and mount `HealthCheckModule`,
   * defaulting to `true`.
   */
  healthCheck?: boolean;
};
