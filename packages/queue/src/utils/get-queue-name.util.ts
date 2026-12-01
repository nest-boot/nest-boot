import type { Abstract } from "@nestjs/common";

import { QUEUE_NAME } from "../queue.constants.js";
import type { BaseQueue } from "../queues/base.queue.js";

/**
 * Reads a queue name without opening a Redis connection.
 * @param target - Declared queue class.
 * @returns Static queue name.
 * @internal
 */
export function getQueueName(target: Abstract<BaseQueue>): string {
  const name = Reflect.getOwnMetadata(QUEUE_NAME, target) as string | undefined;
  if (!name) {
    throw new Error(`Queue class "${target.name}" requires @Queue().`);
  }
  return name;
}
