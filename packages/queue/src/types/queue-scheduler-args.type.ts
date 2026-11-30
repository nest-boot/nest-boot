import type { JobSchedulerTemplateOptions } from "bullmq";
import type { input } from "zod";

import type { JobSchemaSource } from "../interfaces/job-schema-source.interface.js";
import type { JobName } from "./job-name.type.js";
import type { Schemas } from "./schemas.type.js";

/** Typed queues supply an explicit name/data template; untyped queues retain BullMQ defaults. */
export type QueueSchedulerArgs<Q extends JobSchemaSource> =
  undefined extends Q["jobSchemas"]
    ? [
        jobTemplate?: {
          name?: string;
          data?: Record<string, unknown>;
          opts?: JobSchedulerTemplateOptions;
        },
      ]
    : [
        jobTemplate: {
          [K in JobName<Q>]: {
            name: K;
            data: input<Schemas<Q>[K]["data"]>;
            opts?: JobSchedulerTemplateOptions;
          };
        }[JobName<Q>],
      ];
