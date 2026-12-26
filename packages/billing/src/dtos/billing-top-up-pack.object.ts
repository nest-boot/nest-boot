import { Field, Int, ObjectType } from "@nest-boot/graphql";

import { GraphQLBillingBigInt } from "../billing-big-int.constants.js";

/** GraphQL read projection of a configured prepaid Credits top-up pack in the billing catalog. */
@ObjectType({
  description:
    "Declarative prepaid Credits top-up pack configured in the workspace billing catalog.",
})
export class BillingTopUpPack {
  @Field(() => String, {
    description: "Stable machine-readable catalog key of the top-up pack.",
  })
  key!: string;

  @Field(() => String, {
    description: "Human-readable display name of the top-up pack.",
  })
  name!: string;

  @Field(() => String, {
    nullable: true,
    description: "Optional description of the top-up pack, or null if unset.",
  })
  description!: string | null;

  @Field(() => GraphQLBillingBigInt, {
    description: "Atomic Credit units granted when this pack is purchased.",
  })
  credits!: bigint;

  @Field(() => String, {
    description:
      "Formatted display Credits granted when this pack is purchased.",
  })
  formattedCredits!: string;

  @Field(() => Int, {
    nullable: true,
    description:
      "Validity window in days after purchase, or null when granted Credits never expire.",
  })
  expiresInDays!: number | null;

  @Field(() => [String], {
    description:
      "Payment driver identifiers configured to sell this prepaid top-up pack.",
  })
  drivers!: string[];
}
