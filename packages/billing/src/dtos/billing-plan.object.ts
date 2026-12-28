import { Field, Int, ObjectType } from "@nest-boot/graphql";

import { GraphQLBillingBigInt } from "../billing-big-int.constants.js";

/** GraphQL read projection of a configured subscription plan in the billing catalog. */
@ObjectType({
  description:
    "Declarative subscription plan configured in the workspace billing catalog.",
})
export class BillingPlan {
  @Field(() => String, {
    description: "Stable machine-readable catalog key of the plan.",
  })
  key!: string;

  @Field(() => String, {
    description: "Human-readable display name of the subscription plan.",
  })
  name!: string;

  @Field(() => String, {
    nullable: true,
    description: "Optional description of the plan, or null if unset.",
  })
  description!: string | null;

  @Field(() => String, {
    description:
      "Logical subscription slot name occupied by this plan (`default` for primary plans).",
  })
  subscriptionName!: string;

  @Field(() => GraphQLBillingBigInt, {
    description:
      "Atomic Credit units automatically granted on each billing cycle (`0` when none are included).",
  })
  includedCredits!: bigint;

  @Field(() => String, {
    description:
      "Formatted display Credits automatically granted on each billing cycle.",
  })
  formattedIncludedCredits!: string;

  @Field(() => Int, {
    nullable: true,
    description:
      "Trial duration in days offered at checkout, or null when no trial is configured.",
  })
  trialDays!: number | null;

  @Field(() => [String], {
    description:
      "Feature and entitlement keys unlocked while this plan is active or trialing.",
  })
  features!: string[];

  @Field(() => [String], {
    description:
      "Payment driver identifiers configured to sell this subscription plan.",
  })
  drivers!: string[];
}
