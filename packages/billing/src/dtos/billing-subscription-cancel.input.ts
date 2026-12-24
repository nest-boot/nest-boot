import { Field, ID, InputType } from "@nest-boot/graphql";
import { ZodField } from "@nest-boot/validator";

/** Input payload for canceling an active workspace subscription. */
@InputType({
  description: "Parameters for canceling an active workspace subscription.",
})
export class BillingSubscriptionCancelInput {
  @Field(() => ID, {
    nullable: true,
    description:
      "Optional ID of a specific `BillingSubscription` to cancel; defaults to the active `default` slot subscription.",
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

  @Field(() => Boolean, {
    nullable: true,
    description:
      "Cancel immediately instead of scheduling cancellation at the end of the current period (when supported).",
  })
  @ZodField((z) => z.boolean().nullish())
  immediate?: boolean | null;
}
