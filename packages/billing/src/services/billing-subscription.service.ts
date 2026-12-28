import { EntityManager, QueryOrder } from "@mikro-orm/core";
import { Logger } from "@nest-boot/logger";
import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";

import { BILLING_GRANT_PRIORITY } from "../billing.constants.js";
import { BillingDriverRegistry } from "../billing-driver.registry.js";
import { BillingSubscription } from "../entities/billing-subscription.entity.js";
import { BillingCreditGrantSource } from "../enums/billing-credit-grant-source.enum.js";
import { BillingOrderStatus } from "../enums/billing-order-status.enum.js";
import { BillingSubscriptionStatus } from "../enums/billing-subscription-status.enum.js";
import type { NormalizedSubscriptionUpsertedEvent } from "../interfaces/normalized-subscription-upserted-event.interface.js";
import { BillingOrderRepository } from "../repositories/billing-order.repository.js";
import { BillingSubscriptionRepository } from "../repositories/billing-subscription.repository.js";
import { BillingCatalogService } from "./billing-catalog.service.js";
import { BillingCreditService } from "./billing-credit.service.js";
import { BillingCustomerService } from "./billing-customer.service.js";

const ENTITLED_STATUSES: readonly BillingSubscriptionStatus[] = [
  BillingSubscriptionStatus.TRIALING,
  BillingSubscriptionStatus.ACTIVE,
];

/**
 * Manages local workspace `BillingSubscription` projections, plan/feature entitlement checks,
 * cancellation delegation, and one-way recurring cycle Credit grants.
 */
@Injectable()
export class BillingSubscriptionService {
  /**
   * Creates a BillingSubscriptionService instance.
   * @param em - Contextual MikroORM EntityManager.
   * @param logger - Structured request-scoped logger.
   * @param billingDriverRegistry - Registry of configured payment drivers.
   * @param billingCatalogService - Plan and top-up catalog service.
   * @param billingCustomerService - External customer mapping service.
   * @param billingCreditService - Transactional Credits ledger service.
   * @param billingOrderRepository - Repository for `BillingOrder`.
   * @param billingSubscriptionRepository - Repository for `BillingSubscription`.
   */
  constructor(
    private readonly em: EntityManager,
    private readonly logger: Logger,
    private readonly billingDriverRegistry: BillingDriverRegistry,
    private readonly billingCatalogService: BillingCatalogService,
    private readonly billingCustomerService: BillingCustomerService,
    private readonly billingCreditService: BillingCreditService,
    private readonly billingOrderRepository: BillingOrderRepository,
    private readonly billingSubscriptionRepository: BillingSubscriptionRepository,
  ) {}

  /**
   * Finds the active or trialing subscription for a workspace slot (`"default"` by default).
   * @param workspaceId - Workspace UUIDv7 identifier.
   * @param name - Logical subscription slot name.
   * @returns Active `BillingSubscription`, or `null` if none is active.
   */
  async findActiveSubscription(
    workspaceId: string,
    name = "default",
  ): Promise<BillingSubscription | null> {
    return await this.billingSubscriptionRepository.findOne(
      {
        workspace: workspaceId,
        name,
        status: { $in: [...ENTITLED_STATUSES] },
      },
      { orderBy: { createdAt: QueryOrder.DESC } },
    );
  }

  /**
   * Finds a specific workspace subscription by `subscriptionId` or active logical `name` slot.
   * @param params - Workspace lookup options.
   * @param params.workspaceId - Workspace UUIDv7 identifier.
   * @param params.subscriptionId - Optional explicit `BillingSubscription.id`.
   * @param params.name - Logical subscription slot name when `subscriptionId` is omitted.
   * @returns Matching `BillingSubscription`, or `null`.
   */
  async findTargetSubscription(params: {
    workspaceId: string;
    subscriptionId?: string;
    name?: string;
  }): Promise<BillingSubscription | null> {
    if (params.subscriptionId) {
      return await this.billingSubscriptionRepository.findOne({
        id: params.subscriptionId,
        workspace: params.workspaceId,
      });
    }
    return await this.findActiveSubscription(
      params.workspaceId,
      params.name ?? "default",
    );
  }

  /**
   * Lists all active or trialing subscriptions held by a workspace.
   * @param workspaceId - Workspace UUIDv7 identifier.
   * @returns Active or trialing subscriptions.
   */
  async listActiveSubscriptions(
    workspaceId: string,
  ): Promise<BillingSubscription[]> {
    return await this.billingSubscriptionRepository.find(
      {
        workspace: workspaceId,
        status: { $in: [...ENTITLED_STATUSES] },
      },
      { orderBy: { createdAt: QueryOrder.DESC } },
    );
  }

  /**
   * Checks whether a workspace currently holds an active or trialing subscription for `planKey`.
   * @param workspaceId - Workspace UUIDv7 identifier.
   * @param planKey - Catalog plan key.
   * @returns `true` when an active/trialing subscription matches `planKey`.
   */
  async hasActivePlan(workspaceId: string, planKey: string): Promise<boolean> {
    const count = await this.billingSubscriptionRepository.count({
      workspace: workspaceId,
      planKey,
      status: { $in: [...ENTITLED_STATUSES] },
    });
    return count > 0;
  }

  /**
   * Checks whether any active or trialing subscription in the workspace unlocks `featureKey`.
   * @param workspaceId - Workspace UUIDv7 identifier.
   * @param featureKey - Declarative feature flag listed in `BillingPlanDefinition.features`.
   * @returns `true` if unlocked by at least one active plan.
   */
  async hasFeature(workspaceId: string, featureKey: string): Promise<boolean> {
    const active = await this.listActiveSubscriptions(workspaceId);
    for (const sub of active) {
      const plan = this.billingCatalogService.findPlan(sub.planKey);
      if (plan?.features?.includes(featureKey)) {
        return true;
      }
    }
    return false;
  }

  /**
   * Requests cancellation of a workspace subscription via its owning billing driver.
   * @param params - Workspace ID, optional subscription ID or slot name, and immediate flag.
   * @param params.workspaceId - Workspace UUIDv7 identifier.
   * @param params.subscriptionId - Specific local `BillingSubscription.id` (defaults to active `"default"` slot).
   * @param params.name - Subscription slot name when `subscriptionId` is omitted.
   * @param params.immediate - Cancel immediately when supported by the provider.
   * @returns Updated `BillingSubscription` projection.
   * @throws {NotFoundException} When no matching workspace subscription exists.
   */
  async cancelSubscription(params: {
    workspaceId: string;
    subscriptionId?: string;
    name?: string;
    immediate?: boolean;
  }): Promise<BillingSubscription> {
    const subscription = await this.findTargetSubscription(params);

    if (!subscription) {
      throw new NotFoundException(
        "No active workspace subscription found to cancel.",
      );
    }

    const driver = this.billingDriverRegistry.getOrThrow(subscription.driver);
    await driver.cancelSubscription({
      externalSubscriptionId: subscription.externalSubscriptionId,
      immediate: params.immediate,
    });

    if (params.immediate) {
      subscription.status = BillingSubscriptionStatus.CANCELED;
      subscription.canceledAt ??= new Date();
    } else {
      subscription.cancelAtPeriodEnd = true;
    }
    await this.em.flush();

    return subscription;
  }

  /**
   * Withdraws a pending period-end cancellation on an active or trialing workspace subscription.
   * @param params - Workspace ID and optional subscription ID or slot name.
   * @param params.workspaceId - Workspace UUIDv7 identifier.
   * @param params.subscriptionId - Specific local `BillingSubscription.id` (defaults to active `"default"` slot).
   * @param params.name - Subscription slot name when `subscriptionId` is omitted.
   * @returns Updated `BillingSubscription` projection with `cancelAtPeriodEnd = false`.
   * @throws {NotFoundException} When no matching workspace subscription exists.
   * @throws {BadRequestException} When the subscription has already terminated and cannot be resumed.
   */
  async resumeSubscription(params: {
    workspaceId: string;
    subscriptionId?: string;
    name?: string;
  }): Promise<BillingSubscription> {
    const subscription = await this.findTargetSubscription(params);

    if (!subscription) {
      throw new NotFoundException(
        "No active workspace subscription found to resume.",
      );
    }

    if (!ENTITLED_STATUSES.includes(subscription.status)) {
      throw new BadRequestException(
        `Subscription in status "${subscription.status}" cannot be resumed; start a new checkout session instead.`,
      );
    }

    if (!subscription.cancelAtPeriodEnd) {
      return subscription;
    }

    const driver = this.billingDriverRegistry.getOrThrow(subscription.driver);
    const customer = await this.billingCustomerService.findByWorkspaceAndDriver(
      params.workspaceId,
      subscription.driver,
    );
    await driver.resumeSubscription({
      workspaceId: params.workspaceId,
      externalSubscriptionId: subscription.externalSubscriptionId,
      externalCustomerId: customer?.externalCustomerId,
    });

    subscription.cancelAtPeriodEnd = false;
    subscription.canceledAt = null;
    await this.em.flush();

    return subscription;
  }

  /**
   * Applies a normalized `subscription.upserted` webhook event to local persistence and
   * idempotently grants included cycle Credits when a new paid billing cycle starts.
   * @param driverName - Billing driver identifier.
   * @param event - Normalized subscription event.
   * @returns Synchronized `BillingSubscription`, or `null` if workspace ownership could not be resolved.
   */
  async applySubscriptionUpserted(
    driverName: string,
    event: NormalizedSubscriptionUpsertedEvent,
  ): Promise<BillingSubscription | null> {
    return await this.em.transactional(async () => {
      const snap = event.subscription;
      const existing = await this.billingSubscriptionRepository.findOne({
        driver: driverName,
        externalSubscriptionId: snap.externalSubscriptionId,
      });

      const order = event.orderId
        ? await this.billingOrderRepository.findOne({ id: event.orderId })
        : null;

      const customer =
        !event.workspaceId && !order && !existing && snap.externalCustomerId
          ? await this.billingCustomerService.findByExternalCustomerId(
              driverName,
              snap.externalCustomerId,
            )
          : null;

      const workspaceId =
        event.workspaceId ??
        order?.workspace.id ??
        existing?.workspace.id ??
        customer?.workspace.id;

      if (!workspaceId) {
        this.logger.warn(
          "Ignored subscription webhook without resolvable workspace",
          {
            driver: driverName,
            externalSubscriptionId: snap.externalSubscriptionId,
            externalEventId: event.externalEventId,
          },
        );
        return null;
      }

      const mappedPlan = snap.externalProductId
        ? this.billingCatalogService.findPlanByExternalProduct(
            driverName,
            snap.externalProductId,
          )
        : undefined;

      const planKey =
        mappedPlan?.key ??
        event.planKey ??
        order?.itemKey ??
        existing?.planKey ??
        "unknown";
      const plan = this.billingCatalogService.findPlan(planKey);

      if (snap.externalCustomerId) {
        await this.billingCustomerService.upsertCustomer({
          workspaceId,
          driver: driverName,
          externalCustomerId: snap.externalCustomerId,
          email: snap.customerEmail ?? null,
        });
      }

      if (order?.status === BillingOrderStatus.PENDING) {
        if (ENTITLED_STATUSES.includes(snap.status) || event.payment) {
          order.status = BillingOrderStatus.PAID;
          order.paidAt ??= new Date(event.occurredAt);
          if (event.payment?.externalPaymentId) {
            order.externalPaymentId ??= event.payment.externalPaymentId;
          }
          if (event.payment?.amount) {
            order.amount ??= BigInt(event.payment.amount);
          }
          if (event.payment?.taxAmount) {
            order.taxAmount ??= BigInt(event.payment.taxAmount);
          }
          if (event.payment?.currency) {
            order.currency ??= event.payment.currency.toUpperCase();
          }
          if (event.payment?.invoiceUrl) {
            order.invoiceUrl ??= event.payment.invoiceUrl;
          }
        }
      }

      const parseDate = (iso?: string): Date | null =>
        iso ? new Date(iso) : null;

      const subscription =
        existing ??
        this.billingSubscriptionRepository.create({
          workspace: workspaceId,
          driver: driverName,
          name: event.subscriptionName ?? plan?.subscriptionName ?? "default",
          planKey,
          externalSubscriptionId: snap.externalSubscriptionId,
          status: snap.status,
        });

      subscription.planKey = planKey;
      subscription.status = snap.status;
      if (snap.externalProductId !== undefined) {
        subscription.externalProductId = snap.externalProductId;
      }
      if (snap.currentPeriodStart !== undefined) {
        subscription.currentPeriodStart = parseDate(snap.currentPeriodStart);
      }
      if (snap.currentPeriodEnd !== undefined) {
        subscription.currentPeriodEnd = parseDate(snap.currentPeriodEnd);
      }
      if (snap.trialEndsAt !== undefined) {
        subscription.trialEndsAt = parseDate(snap.trialEndsAt);
      }
      if (snap.cancelAtPeriodEnd !== undefined) {
        subscription.cancelAtPeriodEnd = snap.cancelAtPeriodEnd;
      }
      if (snap.canceledAt !== undefined) {
        subscription.canceledAt = parseDate(snap.canceledAt);
      }
      if (snap.endedAt !== undefined) {
        subscription.endedAt = parseDate(snap.endedAt);
      }
      subscription.lastSyncedAt = new Date();
      if (snap.providerMetadata) {
        subscription.providerMetadata = {
          ...subscription.providerMetadata,
          ...snap.providerMetadata,
        };
      }

      if (!existing) {
        this.em.persist(subscription);
      }
      await this.em.flush();

      if (
        event.grantCycleCredits &&
        ENTITLED_STATUSES.includes(subscription.status) &&
        plan?.includedCredits !== undefined
      ) {
        const atomicCredits = this.billingCatalogService.toAtomic(
          plan.includedCredits,
        );
        if (atomicCredits > 0n) {
          const cycleKey =
            event.cycleKey ??
            subscription.currentPeriodStart?.toISOString() ??
            "initial";
          await this.billingCreditService.grant({
            workspaceId,
            amount: atomicCredits,
            source: BillingCreditGrantSource.SUBSCRIPTION,
            priority:
              plan.creditPriority ?? BILLING_GRANT_PRIORITY.SUBSCRIPTION,
            expiresAt: subscription.currentPeriodEnd,
            subscription,
            order,
            idempotencyKey: `sub:${driverName}:${subscription.externalSubscriptionId}:${cycleKey}`,
            description: `${plan.name} cycle Credits`,
            metadata: {
              planKey: plan.key,
              driver: driverName,
              cycleKey,
            },
          });
        }
      }

      return subscription;
    });
  }
}
