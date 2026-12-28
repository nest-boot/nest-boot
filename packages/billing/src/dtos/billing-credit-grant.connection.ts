import { ObjectType } from "@nest-boot/graphql";

import { billingCreditGrantConnectionDefinition } from "../connections/billing-credit-grant.connection-definition.js";

/** Paginated GraphQL cursor connection of workspace Credits grant buckets. */
@ObjectType({
  description:
    "A paginated connection of workspace Credits grant buckets and pagination metadata.",
})
export class BillingCreditGrantConnection
  extends billingCreditGrantConnectionDefinition.Connection {}
