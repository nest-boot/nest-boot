import { Args, Mutation, Query, Resolver } from "@nest-boot/graphql";
import { Count } from "@nest-boot/graphql-connection";

import { BillingCheckoutSession } from "../dtos/billing-checkout-session.object.js";
import { BillingCheckoutSessionCreateInput } from "../dtos/billing-checkout-session-create.input.js";
import { BillingCreditGrantConnection } from "../dtos/billing-credit-grant.connection.js";
import { BillingCreditGrantConnectionArgs } from "../dtos/billing-credit-grant-connection.args.js";
import { BillingCreditGrantCountArgs } from "../dtos/billing-credit-grant-count.args.js";
import { BillingCreditTransactionConnection } from "../dtos/billing-credit-transaction.connection.js";
import { BillingCreditTransactionConnectionArgs } from "../dtos/billing-credit-transaction-connection.args.js";
import { BillingCreditTransactionCountArgs } from "../dtos/billing-credit-transaction-count.args.js";
import { BillingCustomTopUpCheckoutCreateInput } from "../dtos/billing-custom-top-up-checkout-create.input.js";
import { BillingOrderConnection } from "../dtos/billing-order.connection.js";
import { BillingOrderConnectionArgs } from "../dtos/billing-order-connection.args.js";
import { BillingOrderCountArgs } from "../dtos/billing-order-count.args.js";
import { BillingPlan } from "../dtos/billing-plan.object.js";
import { BillingPlanChangeSession } from "../dtos/billing-plan-change-session.object.js";
import { BillingPlanChangeSessionCreateInput } from "../dtos/billing-plan-change-session-create.input.js";
import { BillingPortalSession } from "../dtos/billing-portal-session.object.js";
import { BillingPortalSessionCreateInput } from "../dtos/billing-portal-session-create.input.js";
import { BillingSubscriptionConnection } from "../dtos/billing-subscription.connection.js";
import { BillingSubscriptionCancelInput } from "../dtos/billing-subscription-cancel.input.js";
import { BillingSubscriptionConnectionArgs } from "../dtos/billing-subscription-connection.args.js";
import { BillingSubscriptionCountArgs } from "../dtos/billing-subscription-count.args.js";
import { BillingSubscriptionResumeInput } from "../dtos/billing-subscription-resume.input.js";
import { BillingTopUpPack } from "../dtos/billing-top-up-pack.object.js";
import { BillingSubscription } from "../entities/billing-subscription.entity.js";
import { BillingWallet } from "../entities/billing-wallet.entity.js";
import { BillingService } from "../services/billing.service.js";

/** Root GraphQL queries and mutations for workspace subscriptions, checkouts, and Credits wallets. */
@Resolver()
export class BillingResolver {
  /**
   * Creates a BillingResolver instance.
   * @param billingService - CASL-authorized workspace billing service.
   */
  constructor(private readonly billingService: BillingService) {}

  @Query(() => [BillingPlan], {
    description:
      "Lists subscription plans configured in the workspace billing catalog.",
  })
  billingPlans(): BillingPlan[] {
    return this.billingService.listCatalogPlans();
  }

  @Query(() => [BillingTopUpPack], {
    description:
      "Lists prepaid Credits top-up packs configured in the workspace billing catalog.",
  })
  billingTopUpPacks(): BillingTopUpPack[] {
    return this.billingService.listCatalogTopUpPacks();
  }

  @Query(() => BillingWallet, {
    description:
      "Returns the Credits wallet for the currently authenticated workspace.",
  })
  async billingWallet(): Promise<BillingWallet> {
    return await this.billingService.getCurrentWorkspaceWallet();
  }

  @Query(() => BillingSubscription, {
    nullable: true,
    description:
      "Returns the active or trialing subscription for the current workspace slot, or null if unsubscribed.",
  })
  async activeBillingSubscription(
    @Args("name", {
      type: () => String,
      nullable: true,
      description:
        "Optional logical subscription slot name (defaults to `default`).",
    })
    name?: string | null,
  ): Promise<BillingSubscription | null> {
    return await this.billingService.getCurrentWorkspaceSubscription(
      name ?? "default",
    );
  }

  @Query(() => BillingSubscriptionConnection, {
    description:
      "Paginates subscriptions belonging to the currently authenticated workspace.",
  })
  async billingSubscriptions(@Args() args: BillingSubscriptionConnectionArgs) {
    return await this.billingService.listWorkspaceSubscriptions(args);
  }

  @Query(() => Count, {
    description:
      "Counts subscriptions matching the filter in the currently authenticated workspace.",
  })
  async billingSubscriptionsCount(
    @Args() args: BillingSubscriptionCountArgs,
  ): Promise<Count> {
    return await this.billingService.countWorkspaceSubscriptions(args);
  }

  @Query(() => BillingOrderConnection, {
    description:
      "Paginates billing orders belonging to the currently authenticated workspace.",
  })
  async billingOrders(@Args() args: BillingOrderConnectionArgs) {
    return await this.billingService.listWorkspaceOrders(args);
  }

  @Query(() => Count, {
    description:
      "Counts billing orders matching the filter in the currently authenticated workspace.",
  })
  async billingOrdersCount(
    @Args() args: BillingOrderCountArgs,
  ): Promise<Count> {
    return await this.billingService.countWorkspaceOrders(args);
  }

  @Query(() => BillingCreditGrantConnection, {
    description:
      "Paginates Credits grant buckets belonging to the currently authenticated workspace.",
  })
  async billingCreditGrants(@Args() args: BillingCreditGrantConnectionArgs) {
    return await this.billingService.listWorkspaceCreditGrants(args);
  }

  @Query(() => Count, {
    description:
      "Counts Credits grant buckets matching the filter in the currently authenticated workspace.",
  })
  async billingCreditGrantsCount(
    @Args() args: BillingCreditGrantCountArgs,
  ): Promise<Count> {
    return await this.billingService.countWorkspaceCreditGrants(args);
  }

  @Query(() => BillingCreditTransactionConnection, {
    description:
      "Paginates immutable Credits ledger transactions for the currently authenticated workspace.",
  })
  async billingCreditTransactions(
    @Args() args: BillingCreditTransactionConnectionArgs,
  ) {
    return await this.billingService.listWorkspaceCreditTransactions(args);
  }

  @Query(() => Count, {
    description:
      "Counts immutable Credits ledger transactions matching the filter in the currently authenticated workspace.",
  })
  async billingCreditTransactionsCount(
    @Args() args: BillingCreditTransactionCountArgs,
  ): Promise<Count> {
    return await this.billingService.countWorkspaceCreditTransactions(args);
  }

  @Mutation(() => BillingCheckoutSession, {
    description:
      "Creates a hosted subscription checkout session for the currently authenticated workspace.",
  })
  async billingSubscriptionCheckoutCreate(
    @Args("input", {
      description: "Subscription plan checkout parameters.",
    })
    input: BillingCheckoutSessionCreateInput,
  ): Promise<BillingCheckoutSession> {
    return await this.billingService.createSubscriptionCheckout(input);
  }

  @Mutation(() => BillingCheckoutSession, {
    description:
      "Creates a hosted prepaid Credits top-up checkout session for the currently authenticated workspace.",
  })
  async billingTopUpCheckoutCreate(
    @Args("input", {
      description: "Prepaid top-up pack checkout parameters.",
    })
    input: BillingCheckoutSessionCreateInput,
  ): Promise<BillingCheckoutSession> {
    return await this.billingService.createTopUpCheckout(input);
  }

  @Mutation(() => BillingCheckoutSession, {
    description:
      "Creates a hosted dynamic custom-amount Credits top-up checkout session for the currently authenticated workspace.",
  })
  async billingCustomTopUpCheckoutCreate(
    @Args("input", {
      description: "Dynamic custom-amount Credits top-up checkout parameters.",
    })
    input: BillingCustomTopUpCheckoutCreateInput,
  ): Promise<BillingCheckoutSession> {
    return await this.billingService.createCustomTopUpCheckout(input);
  }

  @Mutation(() => BillingPortalSession, {
    description:
      "Creates a hosted customer self-service billing portal link for the currently authenticated workspace.",
  })
  async billingPortalSessionCreate(
    @Args("input", {
      type: () => BillingPortalSessionCreateInput,
      nullable: true,
      description: "Optional driver and return URL overrides for the portal.",
    })
    input?: BillingPortalSessionCreateInput | null,
  ): Promise<BillingPortalSession> {
    return await this.billingService.createPortalSession(input);
  }

  @Mutation(() => BillingPlanChangeSession, {
    description:
      "Creates a hosted confirmation session to upgrade or downgrade an active subscription plan in the currently authenticated workspace.",
  })
  async billingPlanChangeSessionCreate(
    @Args("input", {
      description:
        "Target plan key and optional subscription or return URL parameters.",
    })
    input: BillingPlanChangeSessionCreateInput,
  ): Promise<BillingPlanChangeSession> {
    return await this.billingService.createPlanChangeSession(input);
  }

  @Mutation(() => BillingSubscription, {
    description:
      "Cancels an active subscription belonging to the currently authenticated workspace.",
  })
  async billingSubscriptionCancel(
    @Args("input", {
      type: () => BillingSubscriptionCancelInput,
      nullable: true,
      description:
        "Optional subscription target and immediate cancellation flag.",
    })
    input?: BillingSubscriptionCancelInput | null,
  ): Promise<BillingSubscription> {
    return await this.billingService.cancelSubscription(input);
  }

  @Mutation(() => BillingSubscription, {
    description:
      "Resumes a subscription scheduled for period-end cancellation in the currently authenticated workspace.",
  })
  async billingSubscriptionResume(
    @Args("input", {
      type: () => BillingSubscriptionResumeInput,
      nullable: true,
      description:
        "Optional subscription target or logical slot name to resume.",
    })
    input?: BillingSubscriptionResumeInput | null,
  ): Promise<BillingSubscription> {
    return await this.billingService.resumeSubscription(input);
  }
}
