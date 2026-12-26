import { ArgsType } from "@nest-boot/graphql";

import { billingCreditGrantConnectionDefinition } from "../connections/billing-credit-grant.connection-definition.js";

/** GraphQL connection arguments for paginating and filtering workspace Credits grants. */
@ArgsType()
export class BillingCreditGrantConnectionArgs
  extends billingCreditGrantConnectionDefinition.ConnectionArgs {}
