import {
  ConnectionBuilder,
  type ConnectionBuildResult,
} from "@nest-boot/graphql-connection";

import { User } from "../entities/user.entity.js";

export const userConnectionDefinition: ConnectionBuildResult<User> =
  new ConnectionBuilder(User)
    .addField({
      field: "name",
      fulltext: "searchableName",
      prefix: true,
      searchable: true,
      filterable: true,
      type: "string",
    })
    .addField({
      field: "email",
      prefix: true,
      searchable: true,
      filterable: true,
      type: "string",
    })
    .addField({
      field: "created_at",
      replacement: "createdAt",
      sortable: true,
      type: "date",
    })
    .build();
