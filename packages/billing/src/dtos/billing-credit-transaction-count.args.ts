import { ArgsType } from "@nest-boot/graphql";

import { billingCreditTransactionConnectionDefinition } from "../connections/billing-credit-transaction.connection-definition.js";

/** GraphQL filter arguments for counting workspace Credits transactions. */
@ArgsType()
export class BillingCreditTransactionCountArgs
  extends billingCreditTransactionConnectionDefinition.CountArgs {}
