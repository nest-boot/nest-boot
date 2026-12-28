import { ObjectType } from "@nest-boot/graphql";

import { billingSubscriptionConnectionDefinition } from "../connections/billing-subscription.connection-definition.js";

/** Paginated GraphQL cursor connection of workspace subscriptions. */
@ObjectType({
  description:
    "A paginated connection of workspace subscriptions and pagination metadata.",
})
export class BillingSubscriptionConnection
  extends billingSubscriptionConnectionDefinition.Connection {}
