import { ArgsType } from "@nest-boot/graphql";

import { billingOrderConnectionDefinition } from "../connections/billing-order.connection-definition.js";

/** GraphQL connection arguments for paginating and filtering workspace billing orders. */
@ArgsType()
export class BillingOrderConnectionArgs
  extends billingOrderConnectionDefinition.ConnectionArgs {}
