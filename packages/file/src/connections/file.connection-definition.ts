import { ObjectType } from "@nest-boot/graphql";
import {
  ConnectionBuilder,
  type ConnectionBuildResult,
} from "@nest-boot/graphql-connection";

import { File } from "../entities/file.entity.js";

export const fileConnectionDefinition: ConnectionBuildResult<File> =
  new ConnectionBuilder(File)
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
ObjectType("FileEdge", {
  isAbstract: true,
  description:
    "An auto-generated type which holds one File and a cursor during pagination.",
})(fileConnectionDefinition.Edge);
