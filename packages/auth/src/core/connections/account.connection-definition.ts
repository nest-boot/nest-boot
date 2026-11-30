import {
  ConnectionBuilder,
  type ConnectionBuildResult,
} from "@nest-boot/graphql-connection";

import { Account } from "../entities/account.entity.js";

export const accountConnectionDefinition: ConnectionBuildResult<Account> =
  new ConnectionBuilder(Account)
    .addField({
      field: "created_at",
      replacement: "createdAt",
      sortable: true,
      type: "date",
    })
    .addField({
      field: "provider_id",
      replacement: "providerId",
      filterable: true,
      type: "string",
    })
    .build();
