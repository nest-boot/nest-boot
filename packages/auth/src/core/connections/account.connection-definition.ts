import { ConnectionBuilder } from "@nest-boot/graphql-connection";

import { Account } from "../entities/account.entity.js";

export const accountConnectionDefinition = new ConnectionBuilder(Account)
  .addField({
    field: "created_at",
    replacement: "createdAt",
    sortable: true,
    type: "datetime",
  })
  .addField({
    field: "provider_id",
    replacement: "providerId",
    filterable: true,
    type: "string",
  })
  .build();
