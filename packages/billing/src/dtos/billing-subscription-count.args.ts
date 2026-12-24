import { ArgsType } from "@nest-boot/graphql";

import { billingSubscriptionConnectionDefinition } from "../connections/billing-subscription.connection-definition.js";

/** GraphQL filter arguments for counting workspace subscriptions. */
@ArgsType()
export class BillingSubscriptionCountArgs
  extends billingSubscriptionConnectionDefinition.CountArgs {}
