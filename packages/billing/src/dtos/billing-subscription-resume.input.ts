import { Field, ID, InputType } from "@nest-boot/graphql";
import { ZodField } from "@nest-boot/validator";

/** Input payload for resuming a workspace subscription scheduled to cancel at period end. */
@InputType({
  description:
    "Parameters for resuming a workspace subscription scheduled for period-end cancellation.",
})
export class BillingSubscriptionResumeInput {
  @Field(() => ID, {
    nullable: true,
    description:
      "Optional ID of a specific `BillingSubscription` to resume; defaults to the active `default` slot subscription.",
  })
  @ZodField((z) => z.string().trim().min(1).nullish())
  subscriptionId?: string | null;

  @Field(() => String, {
    nullable: true,
    description:
      "Optional logical subscription slot name when `subscriptionId` is omitted (defaults to `default`).",
  })
  @ZodField((z) => z.string().trim().min(1).nullish())
  name?: string | null;
}
