import { ArgsType } from "@nest-boot/graphql";

import { billingCreditTransactionConnectionDefinition } from "../connections/billing-credit-transaction.connection-definition.js";

/** GraphQL connection arguments for paginating and filtering workspace Credits transactions. */
@ArgsType()
export class BillingCreditTransactionConnectionArgs
  extends billingCreditTransactionConnectionDefinition.ConnectionArgs {}
