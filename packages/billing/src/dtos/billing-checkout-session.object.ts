import { Field, ID, ObjectType } from "@nest-boot/graphql";

import { BillingOrder } from "../entities/billing-order.entity.js";

/** GraphQL payload returned when a subscription or top-up checkout session is created. */
@ObjectType({
  description:
    "Hosted checkout redirect session and pending workspace billing order.",
})
export class BillingCheckoutSession {
  @Field(() => BillingOrder, {
    description: "Pending workspace billing order created for this checkout.",
  })
  order!: BillingOrder;

  @Field(() => ID, {
    description: "Remote checkout session identifier on the payment provider.",
  })
  externalSessionId!: string;

  @Field(() => String, {
    description: "Hosted checkout URL to redirect the customer to.",
  })
  checkoutUrl!: string;

  @Field(() => Date, {
    nullable: true,
    description:
      "UTC timestamp when the checkout session expires, or null if unreported.",
  })
  expiresAt!: Date | null;
}
