import { ObjectType } from "@nest-boot/graphql";
import { ConnectionBuilder } from "@nest-boot/graphql-connection";

import { WorkspaceMember } from "../entities/workspace-member.entity.js";

export const workspaceMemberConnectionDefinition = new ConnectionBuilder(
  WorkspaceMember,
)
  .addField({
    field: "name",
    fulltext: "searchableName",
    searchable: true,
    filterable: true,
    prefix: true,
    type: "string",
  })
  .addField({
    field: "email",
    searchable: true,
    filterable: true,
    prefix: true,
    type: "string",
  })
  .addField({ field: "type", filterable: true, type: "string" })
  .addField({
    field: "status",
    filterable: true,
    type: "string",
  })
  .addField({
    field: "created_at",
    replacement: "createdAt",
    filterable: true,
    sortable: true,
    type: "datetime",
  })
  .build();

// Optional connection nodes enter the schema through enabled resolvers only.
ObjectType("WorkspaceMemberEdge", {
  isAbstract: true,
  description:
    "An auto-generated type which holds one WorkspaceMember and a cursor during pagination.",
})(workspaceMemberConnectionDefinition.Edge);
