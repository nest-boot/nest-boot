import { Field, ID, ObjectType } from "@nest-boot/graphql";

import { BillingSubscription } from "../entities/billing-subscription.entity.js";

/** GraphQL payload returned when a hosted subscription plan-change confirmation session is created. */
@ObjectType({
  description:
    "Hosted confirmation session for upgrading or downgrading an active workspace subscription plan.",
})
export class BillingPlanChangeSession {
  @Field(() => BillingSubscription, {
    description:
      "The active workspace subscription being upgraded or downgraded.",
  })
  subscription!: BillingSubscription;

  @Field(() => String, {
    description: "Catalog plan key that the subscription will switch to.",
  })
  targetPlanKey!: string;

  @Field(() => ID, {
    nullable: true,
    description:
      "Remote session identifier created on the payment provider, or null if unreported.",
  })
  externalSessionId!: string | null;

  @Field(() => String, {
    description:
      "Hosted confirmation URL where the customer reviews proration details and confirms the plan change.",
  })
  url!: string;

  @Field(() => Date, {
    nullable: true,
    description:
      "UTC timestamp when the hosted plan-change session expires, or null if unreported.",
  })
  expiresAt!: Date | null;
}
