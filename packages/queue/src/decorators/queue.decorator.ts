import type { KebabCaseIdentifier } from "@nest-boot/common";
import { Injectable, type Type } from "@nestjs/common";
import { kebabCase } from "lodash-es";

import { QUEUE_NAME } from "../queue.constants.js";
import type { BaseQueue } from "../queues/base.queue.js";

/**
 * Declares a queue provider and its Redis name.
 * @param name - Stable name, defaulting to the kebab-case class name without Queue.
 * @returns Queue class decorator.
 */
export function Queue<const N extends string>(
  name?: N & KebabCaseIdentifier<N>,
) {
  return (target: Type<BaseQueue>): void => {
    Injectable()(target);
    Reflect.defineMetadata(
      QUEUE_NAME,
      name ?? kebabCase(target.name.replace(/Queue$/, "") || target.name),
      target,
    );
  };
}
