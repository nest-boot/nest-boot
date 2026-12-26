import { ConnectionBuilder } from "@nest-boot/graphql-connection";

import { BillingOrder } from "../entities/billing-order.entity.js";

/** Cursor connection definition for workspace `BillingOrder` queries. */
export const billingOrderConnectionDefinition = new ConnectionBuilder(
  BillingOrder,
)
  .addField({
    field: "driver",
    type: "string",
    filterable: true,
    sortable: true,
  })
  .addField({
    field: "type",
    type: "string",
    filterable: true,
  })
  .addField({
    field: "item_key",
    replacement: "itemKey",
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
    field: "paid_at",
    replacement: "paidAt",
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
