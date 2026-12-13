import type { QueueOptions as BullmqQueueOptions, WorkerOptions } from "bullmq";

/** Options shared by a queue and its managed Worker. The connection defaults to REDIS_URL. */
export type QueueOptions = Omit<
  BullmqQueueOptions & WorkerOptions,
  "connection" | "autorun"
> & {
  connection?: BullmqQueueOptions["connection"];
};
