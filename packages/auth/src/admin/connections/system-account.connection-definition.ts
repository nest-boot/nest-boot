import { ObjectType } from "@nest-boot/graphql";
import {
  ConnectionBuilder,
  type ConnectionBuildResult,
} from "@nest-boot/graphql-connection";

import { SystemAccount } from "../../api-key/entities/system-account.entity.js";

export const systemAccountConnectionDefinition: ConnectionBuildResult<SystemAccount> =
  new ConnectionBuilder(SystemAccount)
    .addField({
      field: "name",
      fulltext: "searchableName",
      searchable: true,
      filterable: true,
      type: "string",
    })
    .addField({ field: "enabled", filterable: true, type: "boolean" })
    .addField({
      field: "created_at",
      replacement: "createdAt",
      sortable: true,
      type: "date",
    })
    .build();

// Referenced only by enabled system-account management APIs.
ObjectType("SystemAccountEdge", {
  isAbstract: true,
  description:
    "An auto-generated type which holds one SystemAccount and a cursor during pagination.",
})(systemAccountConnectionDefinition.Edge);
