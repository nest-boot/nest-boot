import { BaseJob, Job } from "@nest-boot/queue";
import { z } from "zod";

import { BillingQueue } from "../queues/billing.queue.js";
import { normalizedBillingEventSchema } from "../schemas/normalized-billing-event.schema.js";
import type { NormalizedBillingEvent } from "../types/normalized-billing-event.type.js";

const eventFieldSchema = z.custom<NormalizedBillingEvent>(
  (value) => normalizedBillingEventSchema.safeParse(value).success,
  "Invalid NormalizedBillingEvent payload",
);

/** Typed BullMQ job processing a verified and normalized billing webhook event. */
@Job(BillingQueue, "process-webhook")
export class ProcessBillingWebhookJob extends BaseJob {
  readonly dataSchema = z.object({
    driver: z.string().min(1),
    event: eventFieldSchema,
  });

  /** Creates a ProcessBillingWebhookJob producer with exponential retry defaults. */
  constructor() {
    super({
      attempts: 5,
      backoff: { type: "exponential", delay: 1000 },
      removeOnComplete: true,
      removeOnFail: { age: 86_400 },
    });
  }

  /**
   * Enqueues a normalized billing event using a BullMQ-safe deduplicated `jobId`.
   * @param this - Bound job producer instance.
   * @param driver - Billing driver identifier.
   * @param event - Normalized billing event payload.
   * @param index - Event index within a multi-event webhook payload.
   */
  async enqueue(
    this: ProcessBillingWebhookJob,
    driver: string,
    event: NormalizedBillingEvent,
    index = 0,
  ): Promise<void> {
    const safeKey =
      `${driver}--${event.kind}--${event.externalEventId}--${String(index)}`.replaceAll(
        ":",
        "--",
      );
    await this.add({ driver, event }, { jobId: safeKey });
  }
}
