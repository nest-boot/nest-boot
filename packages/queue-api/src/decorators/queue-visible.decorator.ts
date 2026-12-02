import type { BaseQueue } from "@nest-boot/queue";
import type { Type } from "@nestjs/common";

import { QUEUE_VISIBLE } from "../constants/queue-visible.constants.js";

/**
 * Allows a registered queue's Job records to appear in scoped API queries.
 * @returns Queue class decorator. Authorization still applies to every query.
 */
export function QueueVisible() {
  return (target: Type<BaseQueue>): void => {
    Reflect.defineMetadata(QUEUE_VISIBLE, true, target);
  };
}
