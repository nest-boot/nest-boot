import { PreAuthorize, Workspace, WorkspaceMember } from "@nest-boot/auth";
import type { ConnectionResult, Count } from "@nest-boot/graphql-connection";
import { RequestContext } from "@nest-boot/request-context";
import { ForbiddenException, Injectable } from "@nestjs/common";

import type { BillingCheckoutSession } from "../dtos/billing-checkout-session.object.js";
import type { BillingCheckoutSessionCreateInput } from "../dtos/billing-checkout-session-create.input.js";
import { BillingCreditGrantConnection } from "../dtos/billing-credit-grant.connection.js";
import type { BillingCreditGrantConnectionArgs } from "../dtos/billing-credit-grant-connection.args.js";
import { BillingCreditTransactionConnection } from "../dtos/billing-credit-transaction.connection.js";
import type { BillingCreditTransactionConnectionArgs } from "../dtos/billing-credit-transaction-connection.args.js";
import type { BillingCreditTransactionCountArgs } from "../dtos/billing-credit-transaction-count.args.js";
import type { BillingCustomTopUpCheckoutCreateInput } from "../dtos/billing-custom-top-up-checkout-create.input.js";
import { BillingOrderConnection } from "../dtos/billing-order.connection.js";
import type { BillingOrderConnectionArgs } from "../dtos/billing-order-connection.args.js";
import type { BillingOrderCountArgs } from "../dtos/billing-order-count.args.js";
import type { BillingPlan } from "../dtos/billing-plan.object.js";
import type { BillingPlanChangeSession } from "../dtos/billing-plan-change-session.object.js";
import type { BillingPlanChangeSessionCreateInput } from "../dtos/billing-plan-change-session-create.input.js";
import type { BillingPortalSession } from "../dtos/billing-portal-session.object.js";
import type { BillingPortalSessionCreateInput } from "../dtos/billing-portal-session-create.input.js";
import { BillingSubscriptionConnection } from "../dtos/billing-subscription.connection.js";
import type { BillingSubscriptionCancelInput } from "../dtos/billing-subscription-cancel.input.js";
import type { BillingSubscriptionConnectionArgs } from "../dtos/billing-subscription-connection.args.js";
import type { BillingSubscriptionResumeInput } from "../dtos/billing-subscription-resume.input.js";
import type { BillingTopUpPack } from "../dtos/billing-top-up-pack.object.js";
import { BillingCreditGrant } from "../entities/billing-credit-grant.entity.js";
import { BillingCreditTransaction } from "../entities/billing-credit-transaction.entity.js";
import { BillingOrder } from "../entities/billing-order.entity.js";
import { BillingSubscription } from "../entities/billing-subscription.entity.js";
import { BillingWallet } from "../entities/billing-wallet.entity.js";
import { BillingCatalogService } from "./billing-catalog.service.js";
import { BillingCheckoutService } from "./billing-checkout.service.js";
import { BillingSubscriptionService } from "./billing-subscription.service.js";
import { BillingWalletService } from "./billing-wallet.service.js";

/**
 * CASL-authorized workspace billing facade backing GraphQL queries and mutations.
 */
@Injectable()
export class BillingService {
  /**
   * Creates a BillingService instance.
   * @param billingCatalogService - Subscription plans and top-up catalog service.
   * @param billingWalletService - Workspace wallet service.
   * @param billingCheckoutService - Checkout and portal orchestration service.
   * @param billingSubscriptionService - Subscription projection service.
   */
  constructor(
    private readonly billingCatalogService: BillingCatalogService,
    private readonly billingWalletService: BillingWalletService,
    private readonly billingCheckoutService: BillingCheckoutService,
    private readonly billingSubscriptionService: BillingSubscriptionService,
  ) {}

  /**
   * Lists configured subscription plans from the workspace billing catalog.
   * @returns Read-only GraphQL projections of configured subscription plans.
   */
  @PreAuthorize("read", BillingSubscription)
  listCatalogPlans(): BillingPlan[] {
    this.requireCurrentWorkspace();
    return this.billingCatalogService.listPlans().map((plan) => {
      const includedCredits =
        plan.includedCredits !== undefined
          ? this.billingCatalogService.toAtomic(plan.includedCredits)
          : 0n;
      return {
        key: plan.key,
        name: plan.name,
        description: plan.description ?? null,
        subscriptionName: plan.subscriptionName ?? "default",
        includedCredits,
        formattedIncludedCredits:
          this.billingCatalogService.formatAtomic(includedCredits),
        trialDays: plan.trialDays ?? null,
        features: [...(plan.features ?? [])],
        drivers: Object.keys(plan.providers),
      };
    });
  }

  /**
   * Lists configured prepaid Credits top-up packs from the workspace billing catalog.
   * @returns Read-only GraphQL projections of configured top-up packs.
   */
  @PreAuthorize("read", BillingWallet)
  listCatalogTopUpPacks(): BillingTopUpPack[] {
    this.requireCurrentWorkspace();
    return this.billingCatalogService.listTopUpPacks().map((pack) => {
      const credits = this.billingCatalogService.toAtomic(pack.credits);
      const expiresInDays =
        pack.expiresInDays === undefined
          ? this.billingCatalogService.defaultTopUpExpiresInDays
          : pack.expiresInDays;
      return {
        key: pack.key,
        name: pack.name,
        description: pack.description ?? null,
        credits,
        formattedCredits: this.billingCatalogService.formatAtomic(credits),
        expiresInDays,
        drivers: Object.keys(pack.providers),
      };
    });
  }

  /**
   * Loads (or lazily initializes) the active workspace's `BillingWallet`.
   * @returns Workspace `BillingWallet` entity.
   */
  @PreAuthorize("read", BillingWallet)
  async getCurrentWorkspaceWallet(): Promise<BillingWallet> {
    const workspace = this.requireCurrentWorkspace();
    return await this.billingWalletService.getOrCreateWallet(workspace.id);
  }

  /**
   * Computes the real-time spendable atomic Credit balance for a wallet.
   * @param wallet - Target `BillingWallet`.
   * @returns Available atomic Credit units excluding expired grants.
   */
  async getWalletAvailableBalance(wallet: BillingWallet): Promise<bigint> {
    return await this.billingWalletService.getAvailableBalance(
      wallet.workspace.id,
    );
  }

  /**
   * Formats an atomic Credit balance using the configured scale.
   * @param atomicAmount - Atomic Credit units.
   * @returns Trimmed decimal string.
   */
  formatCredits(atomicAmount: bigint): string {
    return this.billingCatalogService.formatAtomic(atomicAmount);
  }

  /**
   * Configured Credit unit code.
   * @returns Credit unit code string.
   */
  get creditCode(): string {
    return this.billingCatalogService.creditCode;
  }

  /**
   * Configured decimal precision scale for atomic Credit storage.
   * @returns Integer decimal scale.
   */
  get creditScale(): number {
    return this.billingCatalogService.creditScale;
  }

  /**
   * Finds the active or trialing subscription for the current workspace slot.
   * @param name - Logical subscription slot name (`"default"` by default).
   * @returns Active `BillingSubscription`, or `null`.
   */
  @PreAuthorize("read", BillingSubscription)
  async getCurrentWorkspaceSubscription(
    name = "default",
  ): Promise<BillingSubscription | null> {
    const workspace = this.requireCurrentWorkspace();
    return await this.billingSubscriptionService.findActiveSubscription(
      workspace.id,
      name,
    );
  }

  /**
   * Paginates billing orders belonging to the current workspace.
   * @param args - Cursor pagination and filter arguments.
   * @returns Paginated `BillingOrder` connection.
   */
  @PreAuthorize("read", BillingOrder)
  async listWorkspaceOrders(
    args: BillingOrderConnectionArgs,
  ): Promise<ConnectionResult<BillingOrder>> {
    const workspace = this.requireCurrentWorkspace();
    return await BillingOrderConnection.find(args, {
      where: { workspace: workspace.id },
    });
  }

  /**
   * Counts billing orders belonging to the current workspace.
   * @param args - Filter arguments.
   * @returns Bounded count result.
   */
  @PreAuthorize("read", BillingOrder)
  async countWorkspaceOrders(args: BillingOrderCountArgs): Promise<Count> {
    const workspace = this.requireCurrentWorkspace();
    return await BillingOrderConnection.count(args, {
      where: { workspace: workspace.id },
    });
  }

  /**
   * Paginates subscriptions belonging to the current workspace.
   * @param args - Cursor pagination and filter arguments.
   * @returns Paginated `BillingSubscription` connection.
   */
  @PreAuthorize("read", BillingSubscription)
  async listWorkspaceSubscriptions(
    args: BillingSubscriptionConnectionArgs,
  ): Promise<ConnectionResult<BillingSubscription>> {
    const workspace = this.requireCurrentWorkspace();
    return await BillingSubscriptionConnection.find(args, {
      where: { workspace: workspace.id },
    });
  }

  /**
   * Paginates Credits grant buckets belonging to the current workspace.
   * @param args - Cursor pagination and filter arguments.
   * @returns Paginated `BillingCreditGrant` connection.
   */
  @PreAuthorize("read", BillingCreditGrant)
  async listWorkspaceCreditGrants(
    args: BillingCreditGrantConnectionArgs,
  ): Promise<ConnectionResult<BillingCreditGrant>> {
    const workspace = this.requireCurrentWorkspace();
    return await BillingCreditGrantConnection.find(args, {
      where: { workspace: workspace.id },
    });
  }

  /**
   * Paginates immutable Credits transactions belonging to the current workspace.
   * @param args - Cursor pagination and filter arguments.
   * @returns Paginated `BillingCreditTransaction` connection.
   */
  @PreAuthorize("read", BillingCreditTransaction)
  async listWorkspaceCreditTransactions(
    args: BillingCreditTransactionConnectionArgs,
  ): Promise<ConnectionResult<BillingCreditTransaction>> {
    const workspace = this.requireCurrentWorkspace();
    return await BillingCreditTransactionConnection.find(args, {
      where: { workspace: workspace.id },
    });
  }

  /**
   * Counts immutable Credits transactions belonging to the current workspace.
   * @param args - Filter arguments.
   * @returns Bounded count result.
   */
  @PreAuthorize("read", BillingCreditTransaction)
  async countWorkspaceCreditTransactions(
    args: BillingCreditTransactionCountArgs,
  ): Promise<Count> {
    const workspace = this.requireCurrentWorkspace();
    return await BillingCreditTransactionConnection.count(args, {
      where: { workspace: workspace.id },
    });
  }

  /**
   * Initiates a subscription checkout session for the current workspace.
   * @param input - Validated checkout session input.
   * @returns Pending order and hosted checkout redirect metadata.
   */
  @PreAuthorize("create", BillingOrder)
  async createSubscriptionCheckout(
    input: BillingCheckoutSessionCreateInput,
  ): Promise<BillingCheckoutSession> {
    const workspace = this.requireCurrentWorkspace();
    const member = this.currentWorkspaceMember;
    const { order, session } =
      await this.billingCheckoutService.createSubscriptionCheckout({
        workspaceId: workspace.id,
        itemKey: input.itemKey,
        driver: input.driver ?? undefined,
        customerEmail: member?.email ?? undefined,
        successUrl: input.successUrl ?? undefined,
        cancelUrl: input.cancelUrl ?? undefined,
        allowPromotionCodes: input.allowPromotionCodes ?? undefined,
        createdBy: member ?? null,
      });

    return {
      order,
      externalSessionId: session.externalSessionId,
      checkoutUrl: session.checkoutUrl,
      expiresAt: session.expiresAt ?? null,
    };
  }

  /**
   * Initiates a prepaid Credits top-up checkout session for the current workspace.
   * @param input - Validated checkout session input.
   * @returns Pending order and hosted checkout redirect metadata.
   */
  @PreAuthorize("create", BillingOrder)
  async createTopUpCheckout(
    input: BillingCheckoutSessionCreateInput,
  ): Promise<BillingCheckoutSession> {
    const workspace = this.requireCurrentWorkspace();
    const member = this.currentWorkspaceMember;
    const { order, session } =
      await this.billingCheckoutService.createTopUpCheckout({
        workspaceId: workspace.id,
        itemKey: input.itemKey,
        driver: input.driver ?? undefined,
        customerEmail: member?.email ?? undefined,
        successUrl: input.successUrl ?? undefined,
        cancelUrl: input.cancelUrl ?? undefined,
        allowPromotionCodes: input.allowPromotionCodes ?? undefined,
        createdBy: member ?? null,
      });

    return {
      order,
      externalSessionId: session.externalSessionId,
      checkoutUrl: session.checkoutUrl,
      expiresAt: session.expiresAt ?? null,
    };
  }

  /**
   * Initiates a dynamic custom-amount Credits top-up checkout session for the current workspace.
   * @param input - Validated custom top-up checkout input.
   * @returns Pending order and hosted checkout redirect metadata.
   */
  @PreAuthorize("create", BillingOrder)
  async createCustomTopUpCheckout(
    input: BillingCustomTopUpCheckoutCreateInput,
  ): Promise<BillingCheckoutSession> {
    const workspace = this.requireCurrentWorkspace();
    const member = this.currentWorkspaceMember;
    const { order, session } =
      await this.billingCheckoutService.createCustomTopUpCheckout({
        workspaceId: workspace.id,
        credits: input.credits,
        driver: input.driver ?? undefined,
        customerEmail: member?.email ?? undefined,
        successUrl: input.successUrl ?? undefined,
        cancelUrl: input.cancelUrl ?? undefined,
        allowPromotionCodes: input.allowPromotionCodes ?? undefined,
        createdBy: member ?? null,
      });

    return {
      order,
      externalSessionId: session.externalSessionId,
      checkoutUrl: session.checkoutUrl,
      expiresAt: session.expiresAt ?? null,
    };
  }

  /**
   * Creates a hosted customer self-service billing portal link for the current workspace.
   * @param input - Validated portal session input.
   * @returns Portal redirect URL and optional expiration.
   */
  @PreAuthorize("update", BillingSubscription)
  async createPortalSession(
    input?: BillingPortalSessionCreateInput | null,
  ): Promise<BillingPortalSession> {
    const workspace = this.requireCurrentWorkspace();
    const member = this.currentWorkspaceMember;
    const session = await this.billingCheckoutService.createPortalSession({
      workspaceId: workspace.id,
      driver: input?.driver ?? undefined,
      customerEmail: member?.email ?? undefined,
      returnUrl: input?.returnUrl ?? undefined,
    });

    return {
      portalUrl: session.portalUrl,
      expiresAt: session.expiresAt ?? null,
    };
  }

  /**
   * Creates a hosted confirmation session to upgrade or downgrade an active workspace subscription plan.
   * @param input - Validated plan-change session input.
   * @returns Current subscription, target plan key, and hosted confirmation redirect URL.
   */
  @PreAuthorize("update", BillingSubscription)
  async createPlanChangeSession(
    input: BillingPlanChangeSessionCreateInput,
  ): Promise<BillingPlanChangeSession> {
    const workspace = this.requireCurrentWorkspace();
    const member = this.currentWorkspaceMember;
    const { subscription, targetPlanKey, session } =
      await this.billingCheckoutService.createPlanChangeSession({
        workspaceId: workspace.id,
        targetPlanKey: input.targetPlanKey,
        subscriptionId: input.subscriptionId ?? undefined,
        name: input.name ?? undefined,
        customerEmail: member?.email ?? undefined,
        returnUrl: input.returnUrl ?? undefined,
      });

    return {
      subscription,
      targetPlanKey,
      externalSessionId: session.externalSessionId ?? null,
      url: session.url,
      expiresAt: session.expiresAt ?? null,
    };
  }

  /**
   * Cancels an active workspace subscription via its owning billing driver.
   * @param input - Cancellation parameters.
   * @returns Updated `BillingSubscription` entity.
   */
  @PreAuthorize("update", BillingSubscription)
  async cancelSubscription(
    input?: BillingSubscriptionCancelInput | null,
  ): Promise<BillingSubscription> {
    const workspace = this.requireCurrentWorkspace();
    return await this.billingSubscriptionService.cancelSubscription({
      workspaceId: workspace.id,
      subscriptionId: input?.subscriptionId ?? undefined,
      name: input?.name ?? undefined,
      immediate: input?.immediate ?? undefined,
    });
  }

  /**
   * Resumes a workspace subscription scheduled to cancel at period end via its owning billing driver.
   * @param input - Subscription resumption parameters.
   * @returns Updated `BillingSubscription` entity.
   */
  @PreAuthorize("update", BillingSubscription)
  async resumeSubscription(
    input?: BillingSubscriptionResumeInput | null,
  ): Promise<BillingSubscription> {
    const workspace = this.requireCurrentWorkspace();
    return await this.billingSubscriptionService.resumeSubscription({
      workspaceId: workspace.id,
      subscriptionId: input?.subscriptionId ?? undefined,
      name: input?.name ?? undefined,
    });
  }

  private requireCurrentWorkspace(): Workspace {
    const workspace = RequestContext.current().get(Workspace);
    if (!workspace) {
      throw new ForbiddenException(
        "An authenticated workspace context is required for billing operations.",
      );
    }
    return workspace;
  }

  private get currentWorkspaceMember(): WorkspaceMember | null {
    return RequestContext.current().get(WorkspaceMember) ?? null;
  }
}
