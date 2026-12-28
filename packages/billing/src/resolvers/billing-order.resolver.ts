import { Args, Parent, ResolveField, Resolver } from "@nest-boot/graphql";
import { Count } from "@nest-boot/graphql-connection";

import { BillingCreditGrantConnection } from "../dtos/billing-credit-grant.connection.js";
import { BillingCreditGrantConnectionArgs } from "../dtos/billing-credit-grant-connection.args.js";
import { BillingCreditGrantCountArgs } from "../dtos/billing-credit-grant-count.args.js";
import { BillingCreditTransactionConnection } from "../dtos/billing-credit-transaction.connection.js";
import { BillingCreditTransactionConnectionArgs } from "../dtos/billing-credit-transaction-connection.args.js";
import { BillingCreditTransactionCountArgs } from "../dtos/billing-credit-transaction-count.args.js";
import { BillingOrder } from "../entities/billing-order.entity.js";
import { BillingConnectionService } from "../services/billing-connection.service.js";

/** Nested GraphQL connection and count resolvers on `BillingOrder` batched via `findByParent` / `countByParent`. */
@Resolver(() => BillingOrder)
export class BillingOrderResolver {
  /**
   * Creates a BillingOrderResolver instance.
   * @param billingConnectionService - CASL-authorized workspace and parent-batched connection service.
   */
  constructor(
    private readonly billingConnectionService: BillingConnectionService,
  ) {}

  @ResolveField(() => BillingCreditGrantConnection, {
    description:
      "Paginates Credits grant buckets issued by this billing order.",
  })
  async creditGrants(
    @Parent() order: BillingOrder,
    @Args() args: BillingCreditGrantConnectionArgs,
  ) {
    return await this.billingConnectionService.listOrderCreditGrants(
      order,
      args,
    );
  }

  @ResolveField(() => Count, {
    description:
      "Counts Credits grant buckets issued by this billing order matching the supplied filter.",
  })
  async creditGrantsCount(
    @Parent() order: BillingOrder,
    @Args() args: BillingCreditGrantCountArgs,
  ): Promise<Count> {
    return await this.billingConnectionService.countOrderCreditGrants(
      order,
      args,
    );
  }

  @ResolveField(() => BillingCreditTransactionConnection, {
    description:
      "Paginates immutable Credits ledger transactions linked to this billing order.",
  })
  async creditTransactions(
    @Parent() order: BillingOrder,
    @Args() args: BillingCreditTransactionConnectionArgs,
  ) {
    return await this.billingConnectionService.listOrderCreditTransactions(
      order,
      args,
    );
  }

  @ResolveField(() => Count, {
    description:
      "Counts immutable Credits ledger transactions linked to this billing order matching the supplied filter.",
  })
  async creditTransactionsCount(
    @Parent() order: BillingOrder,
    @Args() args: BillingCreditTransactionCountArgs,
  ): Promise<Count> {
    return await this.billingConnectionService.countOrderCreditTransactions(
      order,
      args,
    );
  }
}
