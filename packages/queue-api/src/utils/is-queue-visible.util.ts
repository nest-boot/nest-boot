import type { BaseQueue } from "@nest-boot/queue";

import { QUEUE_VISIBLE } from "../constants/queue-visible.constants.js";

/**
 * Checks whether a queue class explicitly enables API queries.
 * @param queue - Registered queue instance.
 * @returns Whether the concrete queue class has its own visibility marker.
 * @internal
 */
export function isQueueVisible(queue: BaseQueue): boolean {
  return Reflect.getOwnMetadata(QUEUE_VISIBLE, queue.constructor) === true;
}
