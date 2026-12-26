import { ConnectionBuilder } from "@nest-boot/graphql-connection";

import { BillingSubscription } from "../entities/billing-subscription.entity.js";

/** Cursor connection definition for workspace `BillingSubscription` queries. */
export const billingSubscriptionConnectionDefinition = new ConnectionBuilder(
  BillingSubscription,
)
  .addField({
    field: "driver",
    type: "string",
    filterable: true,
    sortable: true,
  })
  .addField({
    field: "name",
    type: "string",
    filterable: true,
    sortable: true,
  })
  .addField({
    field: "plan_key",
    replacement: "planKey",
    type: "string",
    filterable: true,
    sortable: true,
  })
  .addField({
    field: "status",
    type: "string",
    filterable: true,
  })
  .addField({
    field: "current_period_end",
    replacement: "currentPeriodEnd",
    type: "datetime",
    filterable: true,
    sortable: true,
  })
  .addField({
    field: "created_at",
    replacement: "createdAt",
    type: "datetime",
    filterable: true,
    sortable: true,
  })
  .build();
