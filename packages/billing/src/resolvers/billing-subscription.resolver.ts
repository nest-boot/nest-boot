import { Args, Parent, ResolveField, Resolver } from "@nest-boot/graphql";
import { Count } from "@nest-boot/graphql-connection";

import { BillingCreditGrantConnection } from "../dtos/billing-credit-grant.connection.js";
import { BillingCreditGrantConnectionArgs } from "../dtos/billing-credit-grant-connection.args.js";
import { BillingCreditGrantCountArgs } from "../dtos/billing-credit-grant-count.args.js";
import { BillingCreditTransactionConnection } from "../dtos/billing-credit-transaction.connection.js";
import { BillingCreditTransactionConnectionArgs } from "../dtos/billing-credit-transaction-connection.args.js";
import { BillingCreditTransactionCountArgs } from "../dtos/billing-credit-transaction-count.args.js";
import { BillingSubscription } from "../entities/billing-subscription.entity.js";
import { BillingConnectionService } from "../services/billing-connection.service.js";

/** Nested GraphQL connection and count resolvers on `BillingSubscription` batched via `findByParent` / `countByParent`. */
@Resolver(() => BillingSubscription)
export class BillingSubscriptionResolver {
  /**
   * Creates a BillingSubscriptionResolver instance.
   * @param billingConnectionService - CASL-authorized workspace and parent-batched connection service.
   */
  constructor(
    private readonly billingConnectionService: BillingConnectionService,
  ) {}

  @ResolveField(() => BillingCreditGrantConnection, {
    description:
      "Paginates recurring cycle Credits grant buckets issued by this subscription.",
  })
  async creditGrants(
    @Parent() subscription: BillingSubscription,
    @Args() args: BillingCreditGrantConnectionArgs,
  ) {
    return await this.billingConnectionService.listSubscriptionCreditGrants(
      subscription,
      args,
    );
  }

  @ResolveField(() => Count, {
    description:
      "Counts recurring cycle Credits grant buckets issued by this subscription matching the supplied filter.",
  })
  async creditGrantsCount(
    @Parent() subscription: BillingSubscription,
    @Args() args: BillingCreditGrantCountArgs,
  ): Promise<Count> {
    return await this.billingConnectionService.countSubscriptionCreditGrants(
      subscription,
      args,
    );
  }

  @ResolveField(() => BillingCreditTransactionConnection, {
    description:
      "Paginates immutable Credits ledger transactions linked to this subscription.",
  })
  async creditTransactions(
    @Parent() subscription: BillingSubscription,
    @Args() args: BillingCreditTransactionConnectionArgs,
  ) {
    return await this.billingConnectionService.listSubscriptionCreditTransactions(
      subscription,
      args,
    );
  }

  @ResolveField(() => Count, {
    description:
      "Counts immutable Credits ledger transactions linked to this subscription matching the supplied filter.",
  })
  async creditTransactionsCount(
    @Parent() subscription: BillingSubscription,
    @Args() args: BillingCreditTransactionCountArgs,
  ): Promise<Count> {
    return await this.billingConnectionService.countSubscriptionCreditTransactions(
      subscription,
      args,
    );
  }
}
