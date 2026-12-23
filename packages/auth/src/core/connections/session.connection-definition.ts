import { ConnectionBuilder } from "@nest-boot/graphql-connection";

import { Session } from "../entities/session.entity.js";

export const sessionConnectionDefinition = new ConnectionBuilder(Session)
  .addField({
    field: "created_at",
    replacement: "createdAt",
    sortable: true,
    type: "datetime",
  })
  .build();
