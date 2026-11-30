import type { BaseProcessor } from "../processors/base.processor.js";
import type { BaseQueue } from "../queues/base.queue.js";
import type { MethodErrors } from "./method-errors.type.js";

/** Checks every declared job independently, including exact job parameters and result types. */
export type ProcessorContract<P extends BaseProcessor, Q extends BaseQueue> = [
  MethodErrors<P, Q>,
] extends [never]
  ? unknown
  : { readonly "Invalid processor methods": MethodErrors<P, Q> };
