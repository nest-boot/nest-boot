import { ArgsType } from "@nest-boot/graphql";

import { billingOrderConnectionDefinition } from "../connections/billing-order.connection-definition.js";

/** GraphQL filter arguments for counting workspace billing orders. */
@ArgsType()
export class BillingOrderCountArgs
  extends billingOrderConnectionDefinition.CountArgs {}
