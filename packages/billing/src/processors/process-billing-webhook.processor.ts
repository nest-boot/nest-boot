import { type JobExecution, Processor } from "@nest-boot/queue";

import { ProcessBillingWebhookJob } from "../jobs/process-billing-webhook.job.js";
import { BillingWebhookService } from "../services/billing-webhook.service.js";

/** BullMQ worker processor executing queued `ProcessBillingWebhookJob` items. */
@Processor(ProcessBillingWebhookJob)
export class ProcessBillingWebhookProcessor {
  /**
   * Creates a ProcessBillingWebhookProcessor instance.
   * @param billingWebhookService - Billing webhook fulfillment service.
   */
  constructor(private readonly billingWebhookService: BillingWebhookService) {}

  /**
   * Processes a queued normalized billing webhook event.
   * @param job - Validated BullMQ job execution.
   */
  async process(
    job: JobExecution<typeof ProcessBillingWebhookJob>,
  ): Promise<void> {
    await this.billingWebhookService.processEvent(
      job.data.driver,
      job.data.event,
    );
  }
}
