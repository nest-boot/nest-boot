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
  formatCurrencyMinorUnits,
  type NormalizedBillingEvent,
  type NormalizedSubscriptionSnapshot,
  type PlanChangeSessionResult,
  type PortalSessionResult,
  type ResumeSubscriptionParams,
} from "@nest-boot/billing";
import { BadRequestException, Inject, Injectable } from "@nestjs/common";
import {
  type AuthenticatedCheckoutParams,
  type AuthenticatedPlanChangeParams,
  TaxCategory,
  verifyWebhook,
  WaffoPancake,
  type WebhookEvent,
} from "@waffo/pancake-ts";

import { MODULE_OPTIONS_TOKEN } from "../billing-waffo-pancake.constants.js";
import type { WaffoPancakeBillingDriverOptions } from "../interfaces/waffo-pancake-billing-driver-options.interface.js";
import type { WaffoPancakeCustomAmountOptions } from "../interfaces/waffo-pancake-custom-amount-options.interface.js";
import { fetchWaffoSubscription } from "../utils/fetch-waffo-subscription.util.js";
import { normalizeWaffoWebhookEvent } from "../utils/normalize-waffo-webhook-event.util.js";

const WAFFO_TAX_CATEGORY_BY_VALUE: Record<`${TaxCategory}`, TaxCategory> = {
  [TaxCategory.DigitalGoods]: TaxCategory.DigitalGoods,
  [TaxCategory.SaaS]: TaxCategory.SaaS,
  [TaxCategory.Software]: TaxCategory.Software,
  [TaxCategory.Ebook]: TaxCategory.Ebook,
  [TaxCategory.OnlineCourse]: TaxCategory.OnlineCourse,
  [TaxCategory.Consulting]: TaxCategory.Consulting,
  [TaxCategory.ProfessionalService]: TaxCategory.ProfessionalService,
};

/**
 * Waffo Pancake Merchant of Record (MoR) driver for `@nest-boot/billing`.
 * Supports global localized checkouts, recurring subscriptions, fixed and dynamic custom-amount
 * Credits top-ups (`priceSnapshot`), authenticated customer portal links, subscription cancellations
 * and resumptions, GraphQL subscription lookups, and RSA-SHA256 webhooks.
 */
@Injectable()
export class WaffoPancakeBillingDriver extends BillingDriver {
  readonly name = "waffo-pancake";

  readonly capabilities: BillingDriverCapabilities;

  private readonly client: WaffoPancake;
  private readonly storeId?: string;
  private readonly defaultCurrency: string;
  private readonly customAmountOptions?: WaffoPancakeCustomAmountOptions;

  /**
   * Creates a WaffoPancakeBillingDriver instance.
   * @param options - Waffo merchant credentials, store ID, custom-amount options, or pre-initialized client.
   * @throws {Error} When neither `client` nor (`merchantId` + `privateKey`) is provided.
   */
  constructor(
    @Inject(MODULE_OPTIONS_TOKEN)
    private readonly options: WaffoPancakeBillingDriverOptions,
  ) {
    super();
    if (options.client) {
      this.client = options.client;
    } else if (options.merchantId?.trim() && options.privateKey?.trim()) {
      this.client = new WaffoPancake({
        merchantId: options.merchantId,
        privateKey: options.privateKey,
        environment: options.environment,
        baseUrl: options.baseUrl,
        webhookPublicKey: options.webhookPublicKey,
      });
    } else {
      throw new Error(
        "WaffoPancakeBillingDriver requires either `client` or both `merchantId` and `privateKey`.",
      );
    }

    this.storeId = options.storeId;
    this.defaultCurrency = (options.defaultCurrency ?? "USD").toUpperCase();
    this.customAmountOptions = options.customAmountPayment;
    this.capabilities = {
      subscription: true,
      oneTimePayment: true,
      customAmountPayment: Boolean(this.customAmountOptions?.productId?.trim()),
      customerPortal: true,
      planChangeSession: true,
      apiCancelSubscription: true,
      apiResumeSubscription: true,
      fetchSubscription: true,
    };
  }

  /**
   * Escape hatch returning the underlying official `WaffoPancake` SDK client.
   * @returns Configured `WaffoPancake` instance.
   */
  getClient(): WaffoPancake {
    return this.client;
  }

  /**
   * Creates an authenticated hosted Waffo Pancake checkout session bound to the workspace identity.
   * Supports dynamic custom-amount payments via `priceSnapshot` when `customAmountPayment` is configured.
   * @param params - Normalized checkout parameters.
   * @returns Checkout session ID, hosted URL, bound customer identity, and expiration timestamp.
   */
  async createCheckoutSession(
    params: CreateCheckoutSessionParams,
  ): Promise<CheckoutSessionResult> {
    const buyerIdentity = params.externalCustomerId ?? params.workspaceId;
    const currency = (params.currency ?? this.defaultCurrency).toUpperCase();
    const isSubscription = params.mode === BillingOrderType.SUBSCRIPTION;

    let productId = params.externalProductId;
    let priceSnapshot: AuthenticatedCheckoutParams["priceSnapshot"];

    if (params.customAmount !== undefined) {
      if (isSubscription) {
        throw new BillingUnsupportedOperationError(
          this.name,
          "customAmountSubscription",
        );
      }
      const configuredProductId = this.customAmountOptions?.productId?.trim();
      if (!configuredProductId) {
        throw new BillingUnsupportedOperationError(
          this.name,
          "customAmountPayment",
        );
      }
      productId = productId ?? configuredProductId;
      const configuredTaxCategory = this.customAmountOptions?.taxCategory;
      priceSnapshot = {
        amount: formatCurrencyMinorUnits(params.customAmount, currency),
        taxCategory: configuredTaxCategory
          ? WAFFO_TAX_CATEGORY_BY_VALUE[configuredTaxCategory]
          : TaxCategory.DigitalGoods,
      };
    }

    if (!productId) {
      throw new BadRequestException(
        "Waffo Pancake checkout requires `externalProductId` (`PROD_...`) or configured `customAmountPayment.productId`.",
      );
    }

    const checkoutParams: AuthenticatedCheckoutParams = {
      productId,
      currency,
      buyerIdentity,
      orderMerchantExternalId: params.orderId,
      metadata: params.metadata,
      ...(priceSnapshot ? { priceSnapshot } : {}),
      ...(params.customerEmail ? { buyerEmail: params.customerEmail } : {}),
      ...(params.successUrl ? { successUrl: params.successUrl } : {}),
      ...(isSubscription && params.trialDays !== undefined
        ? { withTrial: params.trialDays > 0 }
        : {}),
      ...(params.promotionCode
        ? { promotionCode: params.promotionCode.trim() }
        : {}),
      ...(params.allowPromotionCodes !== undefined
        ? { allowPromotionCodes: params.allowPromotionCodes }
        : {}),
      ...(params.providerOptions as Partial<AuthenticatedCheckoutParams>),
    };

    const session =
      await this.client.checkout.authenticated.create(checkoutParams);

    return {
      externalSessionId: session.sessionId,
      checkoutUrl: session.checkoutUrl,
      externalCustomerId: buyerIdentity,
      expiresAt: new Date(session.expiresAt),
    };
  }

  /**
   * Issues a pre-authenticated Waffo Pancake customer portal link (`#token=...`) for the workspace.
   * @param params - Normalized portal session parameters.
   * @returns Hosted customer portal URL and token expiration timestamp.
   * @throws {Error} When `storeId` is not configured on the driver or `providerOptions`.
   */
  override async createPortalSession(
    params: CreatePortalSessionParams,
  ): Promise<PortalSessionResult> {
    const overrideStoreId =
      typeof params.providerOptions?.storeId === "string"
        ? params.providerOptions.storeId
        : undefined;
    const storeId = overrideStoreId ?? this.storeId;

    if (!storeId) {
      throw new Error(
        "WaffoPancakeBillingDriver.createPortalSession requires `storeId` (`STO_...`) in driver options or `providerOptions`.",
      );
    }

    const buyerIdentity = params.externalCustomerId ?? params.workspaceId;
    const link = await this.client.auth.createCustomerPortalLink({
      storeId,
      buyerIdentity,
    });

    return {
      portalUrl: link.portalUrl,
      externalCustomerId: buyerIdentity,
      expiresAt: new Date(link.expiresAt),
    };
  }

  /**
   * Issues an authenticated hosted Waffo Pancake plan-change confirmation link (`#token=...`)
   * via `client.checkout.authenticated.createPlanChange`.
   * @param params - Normalized plan-change session parameters (`externalSubscriptionId` is the origin `ORD_...` ID).
   * @returns Hosted confirmation URL, session ID, customer identity, and expiration timestamp.
   */
  override async createPlanChangeSession(
    params: CreatePlanChangeSessionParams,
  ): Promise<PlanChangeSessionResult> {
    const buyerIdentity = params.externalCustomerId ?? params.workspaceId;
    const currency = (params.currency ?? this.defaultCurrency).toUpperCase();

    const planChangeParams: AuthenticatedPlanChangeParams = {
      originOrderId: params.externalSubscriptionId,
      productId: params.targetExternalProductId,
      currency,
      buyerIdentity,
      metadata: params.metadata,
      ...(params.returnUrl ? { successUrl: params.returnUrl } : {}),
      ...(params.promotionCode
        ? { promotionCode: params.promotionCode.trim() }
        : {}),
      ...(params.allowPromotionCodes !== undefined
        ? { allowPromotionCodes: params.allowPromotionCodes }
        : {}),
      ...(params.providerOptions as Partial<AuthenticatedPlanChangeParams>),
    };

    const session =
      await this.client.checkout.authenticated.createPlanChange(
        planChangeParams,
      );

    return {
      externalSessionId: session.sessionId,
      url: session.checkoutUrl,
      externalCustomerId: buyerIdentity,
      expiresAt: new Date(session.expiresAt),
    };
  }

  /**
   * Cancels an active Waffo Pancake subscription order at period end via `client.orders.cancelSubscription`.
   * Rejects `immediate: true` explicitly because Waffo Pancake preserves paid mid-period access (`canceling`).
   * @param params - Subscription cancellation parameters (`externalSubscriptionId` is the Waffo `ORD_...` ID).
   */
  override async cancelSubscription(
    params: CancelSubscriptionParams,
  ): Promise<void> {
    if (params.immediate) {
      throw new BillingUnsupportedOperationError(
        this.name,
        "immediateCancelSubscription",
      );
    }
    await this.client.orders.cancelSubscription({
      orderId: params.externalSubscriptionId,
    });
  }

  /**
   * Reactivates a `canceling` Waffo Pancake subscription order by issuing a short-lived customer session token
   * and calling `client.customer(token).reactivateSubscription`.
   * @param params - Subscription resumption parameters (`externalSubscriptionId` is the Waffo `ORD_...` ID).
   * @throws {Error} When `storeId` is not configured on the driver.
   */
  override async resumeSubscription(
    params: ResumeSubscriptionParams,
  ): Promise<void> {
    if (!this.storeId) {
      throw new Error(
        "WaffoPancakeBillingDriver.resumeSubscription requires `storeId` (`STO_...`) in driver options.",
      );
    }

    const buyerIdentity = params.externalCustomerId ?? params.workspaceId;
    const { token } = await this.client.auth.issueSessionToken({
      storeId: this.storeId,
      buyerIdentity,
    });
    await this.client.customer(token).reactivateSubscription({
      orderId: params.externalSubscriptionId,
    });
  }

  /**
   * Retrieves and normalizes a remote Waffo Pancake subscription order via `client.graphql.query`.
   * @param externalSubscriptionId - Waffo subscription order Short ID (`ORD_...`).
   * @returns Normalized subscription snapshot, or `null` if not found.
   */
  override async fetchSubscription(
    externalSubscriptionId: string,
  ): Promise<NormalizedSubscriptionSnapshot | null> {
    return await fetchWaffoSubscription(this.client, externalSubscriptionId);
  }

  /**
   * Verifies `x-waffo-signature` (RSA-SHA256) and translates Waffo Pancake events into normalized billing events.
   * @param rawBody - Unparsed raw HTTP payload buffer.
   * @param headers - Incoming HTTP headers.
   * @returns Zero or more normalized billing events.
   */
  async parseWebhook(
    rawBody: Buffer,
    headers: Readonly<Record<string, string | string[] | undefined>>,
  ): Promise<NormalizedBillingEvent[]> {
    const rawSig = headers["x-waffo-signature"];
    const signature = Array.isArray(rawSig) ? rawSig[0] : rawSig;

    let event: WebhookEvent;
    try {
      event = verifyWebhook(rawBody.toString("utf8"), signature, {
        ...(this.options.webhookPublicKey
          ? { publicKeys: this.options.webhookPublicKey }
          : {}),
        ...(this.options.environment
          ? { environment: this.options.environment }
          : {}),
        ...this.options.verifyWebhookOptions,
      });
    } catch (error) {
      throw new BillingWebhookSignatureError(
        this.name,
        error instanceof Error ? error.message : String(error),
      );
    }

    const normalized = normalizeWaffoWebhookEvent(event);
    if (
      event.eventType === "subscription.plan_changed" &&
      !event.data.productMetadata?.productId &&
      !event.data.productMetadata?.planKey
    ) {
      let latestProductId: string | undefined;
      try {
        const snapshot = await this.fetchSubscription(event.data.orderId);
        latestProductId = snapshot?.externalProductId;
      } catch {
        latestProductId = undefined;
      }
      if (latestProductId) {
        return normalized.map((item) =>
          item.kind === "subscription.upserted"
            ? {
                ...item,
                planKey: undefined,
                subscription: {
                  ...item.subscription,
                  externalProductId: latestProductId,
                },
              }
            : item,
        );
      }
    }

    return normalized;
  }
}
