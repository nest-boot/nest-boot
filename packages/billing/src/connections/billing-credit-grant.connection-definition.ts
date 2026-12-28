import { ConnectionBuilder } from "@nest-boot/graphql-connection";

import { BillingCreditGrant } from "../entities/billing-credit-grant.entity.js";

/** Cursor connection definition for workspace `BillingCreditGrant` queries. */
export const billingCreditGrantConnectionDefinition = new ConnectionBuilder(
  BillingCreditGrant,
)
  .addField({
    field: "source",
    type: "string",
    filterable: true,
  })
  .addField({
    field: "status",
    type: "string",
    filterable: true,
  })
  .addField({
    field: "priority",
    type: "number",
    filterable: true,
    sortable: true,
  })
  .addField({
    field: "expires_at",
    replacement: "expiresAt",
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
