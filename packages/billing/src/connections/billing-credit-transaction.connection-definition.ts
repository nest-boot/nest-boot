import { ConnectionBuilder } from "@nest-boot/graphql-connection";

import { BillingCreditTransaction } from "../entities/billing-credit-transaction.entity.js";

/** Cursor connection definition for workspace `BillingCreditTransaction` queries. */
export const billingCreditTransactionConnectionDefinition =
  new ConnectionBuilder(BillingCreditTransaction)
    .addField({
      field: "type",
      type: "string",
      filterable: true,
    })
    .addField({
      field: "created_at",
      replacement: "createdAt",
      type: "datetime",
      filterable: true,
      sortable: true,
    })
    .build();
