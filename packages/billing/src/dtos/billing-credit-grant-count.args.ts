import { ArgsType } from "@nest-boot/graphql";

import { billingCreditGrantConnectionDefinition } from "../connections/billing-credit-grant.connection-definition.js";

/** GraphQL filter arguments for counting workspace Credits grant buckets. */
@ArgsType()
export class BillingCreditGrantCountArgs
  extends billingCreditGrantConnectionDefinition.CountArgs {}
