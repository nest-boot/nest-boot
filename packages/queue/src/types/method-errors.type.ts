import type { BaseProcessor } from "../processors/base.processor.js";
import type { BaseQueue } from "../queues/base.queue.js";
import type { JobName } from "./job-name.type.js";
import type { NamedMethodErrors } from "./named-method-errors.type.js";

export type MethodErrors<
  P extends BaseProcessor,
  Q extends BaseQueue,
> = "process" extends keyof P
  ? "Use named processXXX methods; process is not supported"
  : string extends JobName<Q>
    ? "Queues with processors must declare concrete jobSchemas"
    : NamedMethodErrors<P, Q>;
