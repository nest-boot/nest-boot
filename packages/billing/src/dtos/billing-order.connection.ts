import { ObjectType } from "@nest-boot/graphql";

import { billingOrderConnectionDefinition } from "../connections/billing-order.connection-definition.js";

/** Paginated GraphQL cursor connection of workspace billing orders. */
@ObjectType({
  description:
    "A paginated connection of workspace billing orders and pagination metadata.",
})
export class BillingOrderConnection
  extends billingOrderConnectionDefinition.Connection {}
