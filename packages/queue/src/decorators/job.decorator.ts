import type { KebabCaseIdentifier } from "@nest-boot/common";
import { Inject, Injectable, type Type } from "@nestjs/common";
import { kebabCase } from "lodash-es";

import type { BaseJob } from "../jobs/base.job.js";
import { JOB_NAME } from "../queue.constants.js";
import type { BaseQueue } from "../queues/base.queue.js";

/**
 * Declares a job provider and injects its queue.
 * @param queue - Queue provider used for submission and consumption.
 * @param name - Stable wire name, defaulting to the kebab-case class name without Job.
 * @returns Job class decorator.
 */
export function Job<const N extends string>(
  queue: Type<BaseQueue>,
  name?: N & KebabCaseIdentifier<N>,
) {
  return (target: Type<BaseJob>): void => {
    Injectable()(target);
    Inject(queue)(target.prototype, "queue");
    Reflect.defineMetadata(
      JOB_NAME,
      name ?? kebabCase(target.name.replace(/Job$/, "") || target.name),
      target,
    );
  };
}
