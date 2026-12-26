import { BillingUnsupportedOperationError } from "../errors/billing-unsupported-operation.error.js";
import type { BillingDriverCapabilities } from "../interfaces/billing-driver-capabilities.interface.js";
import type { CancelSubscriptionParams } from "../interfaces/cancel-subscription-params.interface.js";
import type { CheckoutSessionResult } from "../interfaces/checkout-session-result.interface.js";
import type { CreateCheckoutSessionParams } from "../interfaces/create-checkout-session-params.interface.js";
import type { CreatePlanChangeSessionParams } from "../interfaces/create-plan-change-session-params.interface.js";
import type { CreatePortalSessionParams } from "../interfaces/create-portal-session-params.interface.js";
import type { NormalizedSubscriptionSnapshot } from "../interfaces/normalized-subscription-snapshot.interface.js";
import type { PlanChangeSessionResult } from "../interfaces/plan-change-session-result.interface.js";
import type { PortalSessionResult } from "../interfaces/portal-session-result.interface.js";
import type { ResumeSubscriptionParams } from "../interfaces/resume-subscription-params.interface.js";
import type { NormalizedBillingEvent } from "../types/normalized-billing-event.type.js";

/**
 * Abstract payment and subscription provider adapter for `@nest-boot/billing`.
 * Concrete drivers (such as `StripeBillingDriver` and `WaffoPancakeBillingDriver`) implement
 * checkout session creation, webhook signature verification, event normalization, and optional
 * portal / subscription lifecycle operations.
 */
export abstract class BillingDriver {
  /** Unique driver identifier (such as `"stripe"` or `"waffo-pancake"`), also used in `/billing/webhooks/:driver`. */
  abstract readonly name: string;

  /** Declarative capability flags supported by this driver. */
  abstract readonly capabilities: BillingDriverCapabilities;

  /**
   * Creates a hosted checkout session for a subscription or one-time top-up purchase.
   * @param params - Normalized checkout request parameters.
   * @returns Checkout session identifier, redirect URL, and optional expiration.
   */
  abstract createCheckoutSession(
    params: CreateCheckoutSessionParams,
  ): Promise<CheckoutSessionResult>;

  /**
   * Verifies the cryptographic webhook signature and normalizes the payload into standard billing events.
   * Unhandled or informational provider events should return an empty array `[]`.
   * @param rawBody - Unparsed raw HTTP request body buffer.
   * @param headers - Incoming lowercase HTTP request headers.
   * @returns Zero or more normalized billing domain events.
   * @throws {BillingWebhookSignatureError} When signature verification fails.
   */
  abstract parseWebhook(
    rawBody: Buffer,
    headers: Readonly<Record<string, string | string[] | undefined>>,
  ): Promise<NormalizedBillingEvent[]>;

  /**
   * Creates a hosted customer self-service portal link when supported by the provider.
   * @param _params - Normalized portal request parameters.
   * @returns Hosted customer portal redirect URL.
   */
  createPortalSession(
    _params: CreatePortalSessionParams,
  ): Promise<PortalSessionResult> {
    return Promise.reject(
      new BillingUnsupportedOperationError(this.name, "createPortalSession"),
    );
  }

  /**
   * Creates a hosted confirmation session to upgrade or downgrade an active subscription plan when supported.
   * @param _params - Normalized plan-change session parameters.
   * @returns Hosted plan-change confirmation URL and optional session metadata.
   */
  createPlanChangeSession(
    _params: CreatePlanChangeSessionParams,
  ): Promise<PlanChangeSessionResult> {
    return Promise.reject(
      new BillingUnsupportedOperationError(
        this.name,
        "createPlanChangeSession",
      ),
    );
  }

  /**
   * Cancels an active provider-managed subscription programmatically when supported.
   * @param _params - Normalized subscription cancellation parameters.
   * @returns Promise resolving once cancellation is submitted.
   */
  cancelSubscription(_params: CancelSubscriptionParams): Promise<void> {
    return Promise.reject(
      new BillingUnsupportedOperationError(this.name, "cancelSubscription"),
    );
  }

  /**
   * Resumes a subscription scheduled for period-end cancellation when supported by the provider.
   * @param _params - Normalized subscription resumption parameters.
   * @returns Promise resolving once period-end cancellation is withdrawn.
   */
  resumeSubscription(_params: ResumeSubscriptionParams): Promise<void> {
    return Promise.reject(
      new BillingUnsupportedOperationError(this.name, "resumeSubscription"),
    );
  }

  /**
   * Fetches the latest remote subscription snapshot directly from the provider API when supported.
   * @param _externalSubscriptionId - Provider subscription identifier.
   * @returns Latest normalized subscription snapshot, or `null` if unavailable.
   */
  fetchSubscription(
    _externalSubscriptionId: string,
  ): Promise<NormalizedSubscriptionSnapshot | null> {
    return Promise.resolve(null);
  }
}
