import { Logger } from "@nest-boot/logger";
import { Injectable } from "@nestjs/common";

import { BillingDriverRegistry } from "../billing-driver.registry.js";
import { ProcessBillingWebhookJob } from "../jobs/process-billing-webhook.job.js";
import type { NormalizedBillingEvent } from "../types/normalized-billing-event.type.js";
import { BillingCheckoutService } from "./billing-checkout.service.js";
import { BillingSubscriptionService } from "./billing-subscription.service.js";

/**
 * Verifies incoming provider webhooks, enqueues normalized events onto BullMQ,
 * and dispatches queued events to checkout, subscription, and Credits ledger services.
 */
@Injectable()
export class BillingWebhookService {
  /**
   * Creates a BillingWebhookService instance.
   * @param logger - Structured request-scoped logger.
   * @param billingDriverRegistry - Configured billing drivers registry.
   * @param processBillingWebhookJob - BullMQ job producer for async webhook processing.
   * @param billingCheckoutService - Checkout and order fulfillment service.
   * @param billingSubscriptionService - Subscription projection and cycle Credits service.
   */
  constructor(
    private readonly logger: Logger,
    private readonly billingDriverRegistry: BillingDriverRegistry,
    private readonly processBillingWebhookJob: ProcessBillingWebhookJob,
    private readonly billingCheckoutService: BillingCheckoutService,
    private readonly billingSubscriptionService: BillingSubscriptionService,
  ) {}

  /**
   * Verifies the cryptographic signature on an incoming HTTP webhook and enqueues normalized events.
   * @param driverName - Driver route segment (`:driver`).
   * @param rawBody - Unparsed raw request body buffer.
   * @param headers - Incoming HTTP request headers.
   * @returns Count of normalized events enqueued for processing.
   */
  async receiveWebhook(
    driverName: string,
    rawBody: Buffer,
    headers: Readonly<Record<string, string | string[] | undefined>>,
  ): Promise<{ enqueued: number }> {
    const driver = this.billingDriverRegistry.getOrThrow(driverName);
    const events = await driver.parseWebhook(rawBody, headers);

    for (const [index, event] of events.entries()) {
      await this.processBillingWebhookJob.enqueue(driver.name, event, index);
    }

    this.logger.log("Enqueued verified billing webhook events", {
      driver: driver.name,
      count: events.length,
    });

    return { enqueued: events.length };
  }

  /**
   * Applies a single normalized billing event to local persistence idempotently.
   * @param driverName - Billing driver identifier.
   * @param event - Normalized billing event.
   */
  async processEvent(
    driverName: string,
    event: NormalizedBillingEvent,
  ): Promise<void> {
    switch (event.kind) {
      case "payment.succeeded":
        await this.billingCheckoutService.applyPaymentSucceeded(
          driverName,
          event,
        );
        return;
      case "payment.refunded":
        await this.billingCheckoutService.applyPaymentRefunded(
          driverName,
          event,
        );
        return;
      case "subscription.upserted":
        await this.billingSubscriptionService.applySubscriptionUpserted(
          driverName,
          event,
        );
        return;
    }
  }
}
