import { ArgsType } from "@nest-boot/graphql";

import { billingSubscriptionConnectionDefinition } from "../connections/billing-subscription.connection-definition.js";

/** GraphQL connection arguments for paginating and filtering workspace subscriptions. */
@ArgsType()
export class BillingSubscriptionConnectionArgs
  extends billingSubscriptionConnectionDefinition.ConnectionArgs {}
