import { Args, Parent, ResolveField, Resolver } from "@nest-boot/graphql";
import { Count } from "@nest-boot/graphql-connection";

import { BillingCreditTransactionConnection } from "../dtos/billing-credit-transaction.connection.js";
import { BillingCreditTransactionConnectionArgs } from "../dtos/billing-credit-transaction-connection.args.js";
import { BillingCreditTransactionCountArgs } from "../dtos/billing-credit-transaction-count.args.js";
import { BillingCreditGrant } from "../entities/billing-credit-grant.entity.js";
import { BillingConnectionService } from "../services/billing-connection.service.js";

/** Nested GraphQL connection and count resolvers on `BillingCreditGrant` batched via `findByParent` / `countByParent`. */
@Resolver(() => BillingCreditGrant)
export class BillingCreditGrantResolver {
  /**
   * Creates a BillingCreditGrantResolver instance.
   * @param billingConnectionService - CASL-authorized workspace and parent-batched connection service.
   */
  constructor(
    private readonly billingConnectionService: BillingConnectionService,
  ) {}

  @ResolveField(() => BillingCreditTransactionConnection, {
    description:
      "Paginates immutable Credits ledger transactions directly referencing this grant bucket.",
  })
  async creditTransactions(
    @Parent() grant: BillingCreditGrant,
    @Args() args: BillingCreditTransactionConnectionArgs,
  ) {
    return await this.billingConnectionService.listGrantCreditTransactions(
      grant,
      args,
    );
  }

  @ResolveField(() => Count, {
    description:
      "Counts immutable Credits ledger transactions directly referencing this grant bucket matching the supplied filter.",
  })
  async creditTransactionsCount(
    @Parent() grant: BillingCreditGrant,
    @Args() args: BillingCreditTransactionCountArgs,
  ): Promise<Count> {
    return await this.billingConnectionService.countGrantCreditTransactions(
      grant,
      args,
    );
  }
}
