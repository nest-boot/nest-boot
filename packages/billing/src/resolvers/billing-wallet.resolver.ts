import { Int, Parent, ResolveField, Resolver } from "@nest-boot/graphql";

import { GraphQLBillingBigInt } from "../billing-big-int.constants.js";
import { BillingWallet } from "../entities/billing-wallet.entity.js";
import { BillingService } from "../services/billing.service.js";

/** Field resolvers enriching `BillingWallet` with real-time available balances and unit metadata. */
@Resolver(() => BillingWallet)
export class BillingWalletResolver {
  /**
   * Creates a BillingWalletResolver instance.
   * @param billingService - CASL-authorized workspace billing service.
   */
  constructor(private readonly billingService: BillingService) {}

  /**
   * Real-time spendable balance in atomic units, excluding expired unsettled grants.
   * @param wallet - Parent `BillingWallet` entity.
   * @returns Available atomic Credit units.
   */
  @ResolveField(() => GraphQLBillingBigInt, {
    description:
      "Real-time spendable balance in atomic Credit units (immediately excluding any expired grants).",
  })
  async availableBalance(@Parent() wallet: BillingWallet): Promise<bigint> {
    return await this.billingService.getWalletAvailableBalance(wallet);
  }

  /**
   * Human-readable formatted spendable Credit balance at the configured decimal scale.
   * @param wallet - Parent `BillingWallet` entity.
   * @returns Trimmed decimal Credit string (for example `\"1250.5\"`).
   */
  @ResolveField(() => String, {
    description:
      "Human-readable formatted spendable Credit balance using the configured decimal scale.",
  })
  async formattedAvailableBalance(
    @Parent() wallet: BillingWallet,
  ): Promise<string> {
    const available =
      await this.billingService.getWalletAvailableBalance(wallet);
    return this.billingService.formatCredits(available);
  }

  /**
   * Configured Credit unit code (for example `\"credits\"`).
   * @returns Credit unit code string.
   */
  @ResolveField(() => String, {
    description: "Configured Credit unit code for this workspace wallet.",
  })
  creditCode(): string {
    return this.billingService.creditCode;
  }

  /**
   * Configured decimal precision scale for atomic Credit units.
   * @returns Integer decimal scale (`0..18`).
   */
  @ResolveField(() => Int, {
    description:
      "Decimal precision scale converting atomic integer units into display Credits.",
  })
  creditScale(): number {
    return this.billingService.creditScale;
  }
}
