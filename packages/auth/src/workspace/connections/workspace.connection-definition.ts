import { ObjectType } from "@nest-boot/graphql";
import { ConnectionBuilder } from "@nest-boot/graphql-connection";

import { Workspace } from "../entities/workspace.entity.js";

export const workspaceConnectionDefinition = new ConnectionBuilder(Workspace)
  .addField({
    field: "name",
    fulltext: "searchableName",
    searchable: true,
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

// Optional connections must not pull workspace types into a base-only schema.
ObjectType("WorkspaceEdge", {
  isAbstract: true,
  description:
    "An auto-generated type which holds one Workspace and a cursor during pagination.",
})(workspaceConnectionDefinition.Edge);
