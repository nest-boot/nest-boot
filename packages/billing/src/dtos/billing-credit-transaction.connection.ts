import { ObjectType } from "@nest-boot/graphql";

import { billingCreditTransactionConnectionDefinition } from "../connections/billing-credit-transaction.connection-definition.js";

/** Paginated GraphQL cursor connection of immutable workspace Credits transactions. */
@ObjectType({
  description:
    "A paginated connection of workspace Credits transactions and pagination metadata.",
})
export class BillingCreditTransactionConnection
  extends billingCreditTransactionConnectionDefinition.Connection {}
