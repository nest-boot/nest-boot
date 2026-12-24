import { EntityManager } from "@mikro-orm/core";
import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";

import { BILLING_GRANT_PRIORITY } from "../billing.constants.js";
import { BillingDriverRegistry } from "../billing-driver.registry.js";
import type { BillingOrder } from "../entities/billing-order.entity.js";
import type { BillingSubscription } from "../entities/billing-subscription.entity.js";
import { BillingOrderStatus } from "../enums/billing-order-status.enum.js";
import { BillingOrderType } from "../enums/billing-order-type.enum.js";
import { BillingSubscriptionStatus } from "../enums/billing-subscription-status.enum.js";
import { BillingUnsupportedOperationError } from "../errors/billing-unsupported-operation.error.js";
import type { CheckoutSessionResult } from "../interfaces/checkout-session-result.interface.js";
import type { NormalizedPaymentRefundedEvent } from "../interfaces/normalized-payment-refunded-event.interface.js";
import type { NormalizedPaymentSucceededEvent } from "../interfaces/normalized-payment-succeeded-event.interface.js";
import type { PlanChangeSessionResult } from "../interfaces/plan-change-session-result.interface.js";
import type { PortalSessionResult } from "../interfaces/portal-session-result.interface.js";
import type { StartCheckoutParams } from "../interfaces/start-checkout-params.interface.js";
import type { StartCustomTopUpCheckoutParams } from "../interfaces/start-custom-top-up-checkout-params.interface.js";
import type { StartPlanChangeParams } from "../interfaces/start-plan-change-params.interface.js";
import type { StartPortalParams } from "../interfaces/start-portal-params.interface.js";
import { BillingOrderRepository } from "../repositories/billing-order.repository.js";
import { BillingCatalogService } from "./billing-catalog.service.js";
import { BillingCustomerService } from "./billing-customer.service.js";
import { BillingOrderFulfillmentService } from "./billing-order-fulfillment.service.js";
import { BillingSubscriptionService } from "./billing-subscription.service.js";

/**
 * Coordinates workspace checkout session initiation, customer portal session links,
 * and one-time payment / refund webhook fulfillment.
 */
@Injectable()
export class BillingCheckoutService {
  /**
   * Creates a BillingCheckoutService instance.
   * @param em - Contextual MikroORM EntityManager.
   * @param billingDriverRegistry - Registry of configured payment drivers.
   * @param billingCatalogService - Subscription plans and top-up packs catalog service.
   * @param billingCustomerService - External customer mapping service.
   * @param billingSubscriptionService - Subscription projection service.
   * @param billingOrderFulfillmentService - Atomic order payment and refund fulfillment service.
   * @param billingOrderRepository - Repository for `BillingOrder`.
   */
  constructor(
    private readonly em: EntityManager,
    private readonly billingDriverRegistry: BillingDriverRegistry,
    private readonly billingCatalogService: BillingCatalogService,
    private readonly billingCustomerService: BillingCustomerService,
    private readonly billingSubscriptionService: BillingSubscriptionService,
    private readonly billingOrderFulfillmentService: BillingOrderFulfillmentService,
    private readonly billingOrderRepository: BillingOrderRepository,
  ) {}

  /**
   * Creates a `PENDING` subscription `BillingOrder` and initiates a hosted checkout session.
   * @param params - Subscription checkout parameters.
   * @returns Persisted `BillingOrder` and hosted checkout redirect session.
   */
  async createSubscriptionCheckout(params: StartCheckoutParams): Promise<{
    order: BillingOrder;
    session: CheckoutSessionResult;
  }> {
    const driver = this.billingDriverRegistry.getOrThrow(params.driver);
    if (!driver.capabilities.subscription) {
      throw new BillingUnsupportedOperationError(driver.name, "subscription");
    }

    const { plan, mapping } =
      this.billingCatalogService.resolvePlanProviderOrThrow(
        params.itemKey,
        driver.name,
      );

    return await this.initiateCheckout({
      mode: BillingOrderType.SUBSCRIPTION,
      driverName: driver.name,
      externalProductId: mapping.productId,
      currency: mapping.currency,
      mappingOptions: mapping.options,
      trialDays: params.trialDays ?? plan.trialDays,
      subscriptionName: plan.subscriptionName ?? "default",
      params,
    });
  }

  /**
   * Creates a `PENDING` prepaid Credits top-up `BillingOrder` and initiates a hosted checkout session.
   * @param params - Top-up pack checkout parameters.
   * @returns Persisted `BillingOrder` and hosted checkout redirect session.
   */
  async createTopUpCheckout(params: StartCheckoutParams): Promise<{
    order: BillingOrder;
    session: CheckoutSessionResult;
  }> {
    const driver = this.billingDriverRegistry.getOrThrow(params.driver);
    if (!driver.capabilities.oneTimePayment) {
      throw new BillingUnsupportedOperationError(driver.name, "oneTimePayment");
    }

    const { mapping } =
      this.billingCatalogService.resolveTopUpPackProviderOrThrow(
        params.itemKey,
        driver.name,
      );

    return await this.initiateCheckout({
      mode: BillingOrderType.TOP_UP,
      driverName: driver.name,
      externalProductId: mapping.productId,
      currency: mapping.currency,
      mappingOptions: mapping.options,
      params,
    });
  }

  /**
   * Creates a `PENDING` dynamic custom-amount Credits top-up `BillingOrder` and initiates checkout.
   * Works identically across drivers supporting `capabilities.customAmountPayment` (Stripe `price_data` and Waffo `priceSnapshot`).
   * @param params - Custom top-up checkout parameters.
   * @returns Persisted `BillingOrder` and hosted checkout redirect session.
   */
  async createCustomTopUpCheckout(
    params: StartCustomTopUpCheckoutParams,
  ): Promise<{
    order: BillingOrder;
    session: CheckoutSessionResult;
  }> {
    const driver = this.billingDriverRegistry.getOrThrow(params.driver);
    if (!driver.capabilities.customAmountPayment) {
      throw new BillingUnsupportedOperationError(
        driver.name,
        "customAmountPayment",
      );
    }

    const quoted =
      params.amount === undefined
        ? this.billingCatalogService.quoteCustomTopUpOrThrow(
            Number(params.credits),
          )
        : null;
    const currency = (params.currency ?? quoted?.currency ?? "")
      .trim()
      .toUpperCase();
    const customAmount = params.amount ?? quoted?.amount ?? 0n;
    if (!currency || customAmount <= 0n) {
      throw new BadRequestException(
        "Custom top-up checkout requires a positive `amount` and `currency` (or `catalog.customTopUp`).",
      );
    }
    const atomicCredits = params.creditsIsAtomic
      ? BigInt(params.credits)
      : (quoted?.atomicCredits ??
        this.billingCatalogService.toAtomic(params.credits));
    if (atomicCredits <= 0n) {
      throw new BadRequestException(
        "Custom top-up Credits must be strictly greater than zero.",
      );
    }
    const expiresInDays =
      params.expiresInDays === undefined
        ? quoted
          ? quoted.expiresInDays
          : this.billingCatalogService.defaultTopUpExpiresInDays
        : params.expiresInDays;
    const priority =
      params.priority ?? quoted?.priority ?? BILLING_GRANT_PRIORITY.TOP_UP;

    return await this.initiateCheckout({
      mode: BillingOrderType.TOP_UP,
      driverName: driver.name,
      currency,
      customAmount,
      customProductName: params.productName ?? quoted?.productName,
      initialOrderMetadata: {
        customAtomicCredits: atomicCredits.toString(),
        customExpiresInDays: expiresInDays,
        customPriority: priority,
      },
      params: {
        workspaceId: params.workspaceId,
        itemKey: "$custom",
        driver: driver.name,
        customerEmail: params.customerEmail,
        successUrl: params.successUrl,
        cancelUrl: params.cancelUrl,
        promotionCode: params.promotionCode,
        allowPromotionCodes: params.allowPromotionCodes,
        createdBy: params.createdBy,
        metadata: params.metadata,
        providerOptions: params.providerOptions,
      },
    });
  }

  /**
   * Creates a hosted customer self-service portal link for managing subscriptions, cards, and invoices.
   * Persists any external customer identifier lazily provisioned by the driver.
   * @param params - Portal session parameters.
   * @returns Hosted customer portal URL and optional expiration.
   */
  async createPortalSession(
    params: StartPortalParams,
  ): Promise<PortalSessionResult> {
    let driverName = params.driver;
    if (!driverName) {
      const activeSub =
        await this.billingSubscriptionService.findActiveSubscription(
          params.workspaceId,
        );
      driverName = activeSub?.driver;
    }

    const driver = this.billingDriverRegistry.getOrThrow(driverName);
    if (!driver.capabilities.customerPortal) {
      throw new BillingUnsupportedOperationError(driver.name, "customerPortal");
    }

    const customer = await this.billingCustomerService.findByWorkspaceAndDriver(
      params.workspaceId,
      driver.name,
    );

    const session = await driver.createPortalSession({
      workspaceId: params.workspaceId,
      externalCustomerId: customer?.externalCustomerId,
      customerEmail: params.customerEmail ?? customer?.email ?? undefined,
      returnUrl: params.returnUrl,
      providerOptions: params.providerOptions,
    });

    if (
      session.externalCustomerId &&
      session.externalCustomerId !== customer?.externalCustomerId
    ) {
      await this.billingCustomerService.upsertCustomer({
        workspaceId: params.workspaceId,
        driver: driver.name,
        externalCustomerId: session.externalCustomerId,
        email: params.customerEmail ?? customer?.email ?? null,
      });
    }

    return session;
  }

  /**
   * Creates a hosted confirmation session to upgrade or downgrade an active workspace subscription plan.
   * Works identically across Stripe (`subscription_update_confirm` portal flow) and Waffo Pancake (`createPlanChange`).
   * @param params - Subscription plan-change parameters.
   * @returns Active subscription, target plan key, and hosted confirmation session.
   * @throws {NotFoundException} When no matching workspace subscription exists.
   * @throws {BadRequestException} When the subscription is terminated or already on the requested target plan.
   */
  async createPlanChangeSession(params: StartPlanChangeParams): Promise<{
    subscription: BillingSubscription;
    targetPlanKey: string;
    session: PlanChangeSessionResult;
  }> {
    const subscription =
      await this.billingSubscriptionService.findTargetSubscription({
        workspaceId: params.workspaceId,
        subscriptionId: params.subscriptionId,
        name: params.name,
      });

    if (!subscription) {
      throw new NotFoundException(
        "No active workspace subscription found to change plan.",
      );
    }

    if (
      subscription.status !== BillingSubscriptionStatus.ACTIVE &&
      subscription.status !== BillingSubscriptionStatus.TRIALING
    ) {
      throw new BadRequestException(
        `Subscription in status "${subscription.status}" cannot change plans; start a new subscription checkout instead.`,
      );
    }

    if (subscription.planKey === params.targetPlanKey) {
      throw new BadRequestException(
        `Subscription is already on plan "${params.targetPlanKey}".`,
      );
    }

    const driver = this.billingDriverRegistry.getOrThrow(subscription.driver);
    if (!driver.capabilities.planChangeSession) {
      throw new BillingUnsupportedOperationError(
        driver.name,
        "planChangeSession",
      );
    }

    const { mapping } = this.billingCatalogService.resolvePlanProviderOrThrow(
      params.targetPlanKey,
      driver.name,
    );
    if (
      subscription.externalProductId &&
      subscription.externalProductId === mapping.productId
    ) {
      throw new BadRequestException(
        `Target plan "${params.targetPlanKey}" maps to the same provider product as the current subscription.`,
      );
    }

    const customer = await this.billingCustomerService.findByWorkspaceAndDriver(
      params.workspaceId,
      driver.name,
    );

    const metadata: Record<string, string> = {
      ...(params.metadata ?? {}),
      workspaceId: params.workspaceId,
      subscriptionName: subscription.name,
      itemKey: params.targetPlanKey,
      externalProductId: mapping.productId,
    };

    const promotionCode = params.promotionCode?.trim();
    const session = await driver.createPlanChangeSession({
      workspaceId: params.workspaceId,
      externalSubscriptionId: subscription.externalSubscriptionId,
      targetPlanKey: params.targetPlanKey,
      targetExternalProductId: mapping.productId,
      currency: mapping.currency,
      externalCustomerId: customer?.externalCustomerId,
      customerEmail: params.customerEmail ?? customer?.email ?? undefined,
      returnUrl: params.returnUrl,
      ...(promotionCode ? { promotionCode } : {}),
      allowPromotionCodes: params.allowPromotionCodes,
      metadata,
      providerOptions: {
        ...(mapping.options ?? {}),
        ...(params.providerOptions ?? {}),
      },
    });

    if (
      session.externalCustomerId &&
      session.externalCustomerId !== customer?.externalCustomerId
    ) {
      await this.billingCustomerService.upsertCustomer({
        workspaceId: params.workspaceId,
        driver: driver.name,
        externalCustomerId: session.externalCustomerId,
        email: params.customerEmail ?? customer?.email ?? null,
      });
    }

    return {
      subscription,
      targetPlanKey: params.targetPlanKey,
      session,
    };
  }

  /**
   * Fulfills a normalized `payment.succeeded` webhook event.
   * @param driverName - Billing driver identifier.
   * @param event - Normalized payment completion event.
   * @returns Updated `BillingOrder`, or `null` if no matching order was found.
   */
  async applyPaymentSucceeded(
    driverName: string,
    event: NormalizedPaymentSucceededEvent,
  ): Promise<BillingOrder | null> {
    return await this.billingOrderFulfillmentService.applyPaymentSucceeded(
      driverName,
      event,
    );
  }

  /**
   * Processes a normalized `payment.refunded` webhook event.
   * @param driverName - Billing driver identifier.
   * @param event - Normalized refund event.
   * @returns Updated `BillingOrder`, or `null` if no matching order was found.
   */
  async applyPaymentRefunded(
    driverName: string,
    event: NormalizedPaymentRefundedEvent,
  ): Promise<BillingOrder | null> {
    return await this.billingOrderFulfillmentService.applyPaymentRefunded(
      driverName,
      event,
    );
  }

  private async initiateCheckout(input: {
    mode: BillingOrderType;
    driverName: string;
    externalProductId?: string;
    currency?: string;
    customAmount?: bigint;
    customProductName?: string;
    initialOrderMetadata?: Record<string, unknown>;
    mappingOptions?: Record<string, unknown>;
    trialDays?: number;
    subscriptionName?: string;
    params: StartCheckoutParams;
  }): Promise<{ order: BillingOrder; session: CheckoutSessionResult }> {
    const { params } = input;
    const driver = this.billingDriverRegistry.getOrThrow(input.driverName);
    const existingCustomer =
      await this.billingCustomerService.findByWorkspaceAndDriver(
        params.workspaceId,
        driver.name,
      );

    const order = this.billingOrderRepository.create({
      workspace: params.workspaceId,
      createdBy: params.createdBy ?? null,
      driver: driver.name,
      type: input.mode,
      itemKey: params.itemKey,
      status: BillingOrderStatus.PENDING,
      currency: input.currency?.toUpperCase() ?? null,
      amount: input.customAmount ?? null,
      providerMetadata: input.initialOrderMetadata ?? {},
    });
    this.em.persist(order);
    await this.em.flush();

    const metadata: Record<string, string> = {
      ...(params.metadata ?? {}),
      workspaceId: params.workspaceId,
      orderId: order.id,
      type: input.mode,
      itemKey: params.itemKey,
      ...(input.externalProductId
        ? { externalProductId: input.externalProductId }
        : {}),
      ...(input.subscriptionName
        ? { subscriptionName: input.subscriptionName }
        : {}),
    };

    const promotionCode = params.promotionCode?.trim();
    const session = await driver.createCheckoutSession({
      mode: input.mode,
      workspaceId: params.workspaceId,
      orderId: order.id,
      itemKey: params.itemKey,
      externalProductId: input.externalProductId,
      customAmount: input.customAmount,
      customProductName: input.customProductName,
      currency: input.currency,
      externalCustomerId: existingCustomer?.externalCustomerId,
      customerEmail:
        params.customerEmail ?? existingCustomer?.email ?? undefined,
      successUrl: params.successUrl,
      cancelUrl: params.cancelUrl,
      trialDays: input.trialDays,
      ...(promotionCode ? { promotionCode } : {}),
      allowPromotionCodes: params.allowPromotionCodes,
      metadata,
      providerOptions: {
        ...(input.mappingOptions ?? {}),
        ...(params.providerOptions ?? {}),
      },
    });

    order.externalSessionId = session.externalSessionId;
    await this.em.flush();

    if (session.externalCustomerId) {
      await this.billingCustomerService.upsertCustomer({
        workspaceId: params.workspaceId,
        driver: driver.name,
        externalCustomerId: session.externalCustomerId,
        email: params.customerEmail ?? existingCustomer?.email ?? null,
      });
    }

    return { order, session };
  }
}
