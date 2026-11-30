import {
  ConnectionBuilder,
  type ConnectionBuildResult,
} from "@nest-boot/graphql-connection";

import { Session } from "../entities/session.entity.js";

export const sessionConnectionDefinition: ConnectionBuildResult<Session> =
  new ConnectionBuilder(Session)
    .addField({
      field: "created_at",
      replacement: "createdAt",
      sortable: true,
      type: "date",
    })
    .build();
