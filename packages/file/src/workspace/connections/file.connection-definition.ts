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
    })
    .addField({ field: "mimeType", type: "string", filterable: true })
    .addField({
      field: "createdAt",
      type: "date",
      sortable: true,
      filterable: true,
    })
    .build();
