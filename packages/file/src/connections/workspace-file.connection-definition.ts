import { ObjectType } from "@nest-boot/graphql";
import {
  ConnectionBuilder,
  type ConnectionBuildResult,
} from "@nest-boot/graphql-connection";

import { WorkspaceFile } from "../entities/workspace-file.entity.js";

export const workspaceFileConnectionDefinition: ConnectionBuildResult<WorkspaceFile> =
  new ConnectionBuilder(WorkspaceFile)
    .addField({
      field: "filename",
      type: "string",
      sortable: true,
      filterable: true,
      searchable: true,
      fulltext: "searchableText",
    })
    .addField({
      field: "mime_type",
      replacement: "mimeType",
      type: "string",
      filterable: true,
    })
    .addField({
      field: "created_at",
      replacement: "createdAt",
      type: "date",
      sortable: true,
      filterable: true,
    })
    .addField({
      field: "used",
      type: "boolean",
      filterable: true,
    })
    .build();

// Include this edge only when a resolver exposes its connection.
ObjectType("WorkspaceFileEdge", {
  isAbstract: true,
  description:
    "An auto-generated type which holds one WorkspaceFile and a cursor during pagination.",
})(workspaceFileConnectionDefinition.Edge);
