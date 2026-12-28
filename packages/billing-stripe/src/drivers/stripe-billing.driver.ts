import {
  BillingDriver,
  type BillingDriverCapabilities,
  BillingOrderType,
  BillingUnsupportedOperationError,
  BillingWebhookSignatureError,
  type CancelSubscriptionParams,
  type CheckoutSessionResult,
  type CreateCheckoutSessionParams,
  type CreatePlanChangeSessionParams,
  type CreatePortalSessionParams,
  type NormalizedBillingEvent,
  type NormalizedSubscriptionSnapshot,
  type PlanChangeSessionResult,
  type PortalSessionResult,
  type ResumeSubscriptionParams,
} from "@nest-boot/billing";
import { BadRequestException, Inject, Injectable } from "@nestjs/common";
import Stripe from "stripe";

import { MODULE_OPTIONS_TOKEN } from "../billing-stripe.constants.js";
import type { StripeBillingDriverOptions } from "../interfaces/stripe-billing-driver-options.interface.js";
import type { StripeCustomAmountOptions } from "../interfaces/stripe-custom-amount-options.interface.js";
import { normalizeStripeSubscription } from "../utils/normalize-stripe-subscription.util.js";
import { normalizeStripeWebhookEvent } from "../utils/normalize-stripe-webhook-event.util.js";
import { resolveStripePromotionCode } from "../utils/resolve-stripe-promotion-code.util.js";

/**
 * Stripe payment gateway driver for `@nest-boot/billing`.
 * Supports recurring subscriptions, fixed and dynamic custom-amount Credits top-ups,
 * lazy-customer self-service portals, programmatic cancellations and resumptions,
 * remote subscription lookups, and HMAC-SHA256 webhook normalization.
 */
@Injectable()
export class StripeBillingDriver extends BillingDriver {
  readonly name = "stripe";

  readonly capabilities: BillingDriverCapabilities = {
    subscription: true,
    oneTimePayment: true,
    customAmountPayment: true,
    customerPortal: true,
    planChangeSession: true,
    apiCancelSubscription: true,
    apiResumeSubscription: true,
    fetchSubscription: true,
  };

  private readonly stripe: Stripe;
  private readonly webhookSecret: string;
  private readonly customAmountOptions?: StripeCustomAmountOptions;

  /**
   * Creates a StripeBillingDriver instance.
   * @param options - Stripe API credentials, webhook secret, or pre-built client.
   * @throws {Error} When neither `client` nor `apiKey` is provided, or `webhookSecret` is empty.
   */
  constructor(
    @Inject(MODULE_OPTIONS_TOKEN)
    options: StripeBillingDriverOptions,
  ) {
    super();
    if (!options.webhookSecret?.trim()) {
      throw new Error(
        "StripeBillingDriver requires a non-empty webhookSecret.",
      );
    }
    if (options.client) {
      this.stripe = options.client;
    } else if (options.apiKey?.trim()) {
      this.stripe = new Stripe(options.apiKey, options.config);
    } else {
      throw new Error(
        "StripeBillingDriver requires either `apiKey` or `client`.",
      );
    }
    this.webhookSecret = options.webhookSecret;
    this.customAmountOptions = options.customAmountPayment;
  }

  /**
   * Escape hatch returning the underlying official `Stripe` SDK client.
   * @returns Configured `Stripe` instance.
   */
  getClient(): Stripe {
    return this.stripe;
  }

  /**
   * Creates a hosted Stripe Checkout Session for a subscription, fixed top-up pack, or custom-amount top-up.
   * @param params - Normalized checkout parameters.
   * @returns Checkout session ID, hosted URL, and expiration timestamp.
   */
  async createCheckoutSession(
    params: CreateCheckoutSessionParams,
  ): Promise<CheckoutSessionResult> {
    const isSubscription = params.mode === BillingOrderType.SUBSCRIPTION;
    let lineItem: Stripe.Checkout.SessionCreateParams.LineItem;

    if (params.customAmount !== undefined) {
      if (isSubscription) {
        throw new BillingUnsupportedOperationError(
          this.name,
          "customAmountSubscription",
        );
      }
      const currency = (params.currency ?? "USD").trim().toLowerCase();
      lineItem = {
        price_data: {
          currency,
          unit_amount: Number(params.customAmount),
          ...(this.customAmountOptions?.productId
            ? { product: this.customAmountOptions.productId }
            : {
                product_data: {
                  name:
                    params.customProductName ??
                    this.customAmountOptions?.productName ??
                    "Credits Top-Up",
                },
              }),
        },
        quantity: 1,
      };
    } else {
      if (!params.externalProductId) {
        throw new BadRequestException(
          "Stripe checkout requires `externalProductId` (`price_...`) when `customAmount` is not specified.",
        );
      }
      lineItem = {
        price: params.externalProductId,
        quantity: 1,
      };
    }

    const baseParams: Stripe.Checkout.SessionCreateParams = {
      mode: isSubscription ? "subscription" : "payment",
      line_items: [lineItem],
      client_reference_id: params.orderId,
      metadata: params.metadata,
      ...(params.externalCustomerId
        ? { customer: params.externalCustomerId }
        : {
            ...(params.customerEmail
              ? { customer_email: params.customerEmail }
              : {}),
            ...(!isSubscription ? { customer_creation: "always" } : {}),
          }),
      ...(params.successUrl ? { success_url: params.successUrl } : {}),
      ...(params.cancelUrl ? { cancel_url: params.cancelUrl } : {}),
      ...(params.promotionCode
        ? {
            discounts: [
              {
                promotion_code: await resolveStripePromotionCode(
                  this.stripe,
                  params.promotionCode,
                ),
              },
            ],
          }
        : params.allowPromotionCodes !== undefined
          ? { allow_promotion_codes: params.allowPromotionCodes }
          : {}),
      ...(isSubscription
        ? {
            subscription_data: {
              metadata: params.metadata,
              ...(params.trialDays !== undefined && params.trialDays > 0
                ? { trial_period_days: params.trialDays }
                : {}),
            },
          }
        : {
            payment_intent_data: {
              metadata: params.metadata,
            },
          }),
      ...(params.providerOptions as Partial<Stripe.Checkout.SessionCreateParams>),
    };

    const session = await this.stripe.checkout.sessions.create(baseParams);
    if (!session.url) {
      throw new Error(
        `Stripe checkout session "${session.id}" did not return a hosted redirect URL.`,
      );
    }

    const externalCustomerId =
      typeof session.customer === "string"
        ? session.customer
        : session.customer?.id;

    return {
      externalSessionId: session.id,
      checkoutUrl: session.url,
      externalCustomerId,
      expiresAt: session.expires_at
        ? new Date(session.expires_at * 1000)
        : undefined,
    };
  }

  /**
   * Creates a hosted Stripe Billing Portal session for self-service subscription and card management.
   * Lazily creates a Stripe Customer (`cus_...`) if the workspace has not checked out yet,
   * matching Waffo Pancake's immediate portal availability.
   * @param params - Normalized portal parameters.
   * @returns Hosted portal redirect URL and resolved `externalCustomerId`.
   */
  override async createPortalSession(
    params: CreatePortalSessionParams,
  ): Promise<PortalSessionResult> {
    let customerId = params.externalCustomerId;
    if (!customerId) {
      const created = await this.stripe.customers.create({
        ...(params.customerEmail ? { email: params.customerEmail } : {}),
        metadata: { workspaceId: params.workspaceId },
      });
      customerId = created.id;
    }

    const session = await this.stripe.billingPortal.sessions.create({
      customer: customerId,
      ...(params.returnUrl ? { return_url: params.returnUrl } : {}),
      ...(params.providerOptions as Partial<Stripe.BillingPortal.SessionCreateParams>),
    });

    return {
      portalUrl: session.url,
      externalCustomerId: customerId,
    };
  }

  /**
   * Creates a hosted Stripe Billing Portal confirmation session (`flow_data.type = "subscription_update_confirm"`)
   * targeting the requested subscription price so the customer can review prorated charges and confirm.
   * @param params - Normalized plan-change session parameters.
   * @returns Hosted confirmation URL, portal session ID, and resolved customer ID.
   */
  override async createPlanChangeSession(
    params: CreatePlanChangeSessionParams,
  ): Promise<PlanChangeSessionResult> {
    const remoteSub = await this.stripe.subscriptions.retrieve(
      params.externalSubscriptionId,
    );
    const primaryItem = remoteSub.items?.data?.[0];
    if (!primaryItem?.id) {
      throw new BadRequestException(
        `Stripe subscription "${params.externalSubscriptionId}" has no updatable subscription item.`,
      );
    }

    const remoteCustomerId =
      typeof remoteSub.customer === "string"
        ? remoteSub.customer
        : remoteSub.customer?.id;
    const customerId = params.externalCustomerId ?? remoteCustomerId;
    if (!customerId) {
      throw new BadRequestException(
        `Stripe subscription "${params.externalSubscriptionId}" has no associated Stripe customer.`,
      );
    }

    const resolvedPromoId = params.promotionCode
      ? await resolveStripePromotionCode(this.stripe, params.promotionCode)
      : undefined;

    const session = await this.stripe.billingPortal.sessions.create({
      customer: customerId,
      ...(params.returnUrl ? { return_url: params.returnUrl } : {}),
      flow_data: {
        type: "subscription_update_confirm",
        subscription_update_confirm: {
          subscription: params.externalSubscriptionId,
          items: [
            {
              id: primaryItem.id,
              price: params.targetExternalProductId,
            },
          ],
          ...(resolvedPromoId
            ? { discounts: [{ promotion_code: resolvedPromoId }] }
            : {}),
        },
        ...(params.returnUrl
          ? {
              after_completion: {
                type: "redirect",
                redirect: { return_url: params.returnUrl },
              },
            }
          : {}),
      },
      ...(params.providerOptions as Partial<Stripe.BillingPortal.SessionCreateParams>),
    });

    return {
      externalSessionId: session.id,
      url: session.url,
      externalCustomerId: customerId,
    };
  }

  /**
   * Cancels a Stripe subscription immediately or schedules `cancel_at_period_end`.
   * @param params - Subscription cancellation parameters.
   */
  override async cancelSubscription(
    params: CancelSubscriptionParams,
  ): Promise<void> {
    if (params.immediate) {
      await this.stripe.subscriptions.cancel(params.externalSubscriptionId);
      return;
    }
    await this.stripe.subscriptions.update(params.externalSubscriptionId, {
      cancel_at_period_end: true,
    });
  }

  /**
   * Clears `cancel_at_period_end` on an active Stripe subscription before period expiration.
   * @param params - Subscription resumption parameters.
   */
  override async resumeSubscription(
    params: ResumeSubscriptionParams,
  ): Promise<void> {
    await this.stripe.subscriptions.update(params.externalSubscriptionId, {
      cancel_at_period_end: false,
    });
  }

  /**
   * Retrieves and normalizes a remote Stripe subscription by ID.
   * @param externalSubscriptionId - Stripe subscription ID (`sub_...`).
   * @returns Normalized subscription snapshot.
   */
  override async fetchSubscription(
    externalSubscriptionId: string,
  ): Promise<NormalizedSubscriptionSnapshot | null> {
    const sub = await this.stripe.subscriptions.retrieve(
      externalSubscriptionId,
    );
    return normalizeStripeSubscription(sub);
  }

  /**
   * Verifies `stripe-signature` and translates Stripe webhook events into normalized billing events.
   * @param rawBody - Unparsed raw HTTP payload buffer.
   * @param headers - Incoming HTTP headers.
   * @returns Zero or more normalized billing events.
   */
  parseWebhook(
    rawBody: Buffer,
    headers: Readonly<Record<string, string | string[] | undefined>>,
  ): Promise<NormalizedBillingEvent[]> {
    const rawHeader = headers["stripe-signature"];
    const signature = Array.isArray(rawHeader) ? rawHeader[0] : rawHeader;
    if (!signature) {
      return Promise.reject(
        new BillingWebhookSignatureError(
          this.name,
          "Missing stripe-signature header.",
        ),
      );
    }

    let event: Stripe.Event;
    try {
      event = this.stripe.webhooks.constructEvent(
        rawBody,
        signature,
        this.webhookSecret,
      );
    } catch (error) {
      return Promise.reject(
        new BillingWebhookSignatureError(
          this.name,
          error instanceof Error ? error.message : String(error),
        ),
      );
    }

    return Promise.resolve(normalizeStripeWebhookEvent(event));
  }
}
