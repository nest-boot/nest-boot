import { ObjectType } from "@nest-boot/graphql";
import {
  ConnectionBuilder,
  type ConnectionBuildResult,
} from "@nest-boot/graphql-connection";

import { WorkspaceInvitation } from "../entities/workspace-invitation.entity.js";

export const workspaceInvitationConnectionDefinition: ConnectionBuildResult<WorkspaceInvitation> =
  new ConnectionBuilder(WorkspaceInvitation)
    .addField({
      field: "email",
      filterable: true,
      searchable: true,
      type: "string",
    })
    .addField({ field: "status", filterable: true, type: "string" })
    .addField({
      field: "created_at",
      replacement: "createdAt",
      filterable: true,
      sortable: true,
      type: "date",
    })
    .build();

// Keep optional connection nodes out of the base-only schema.
ObjectType("WorkspaceInvitationEdge", {
  isAbstract: true,
  description:
    "An auto-generated type which holds one WorkspaceInvitation and a cursor during pagination.",
})(workspaceInvitationConnectionDefinition.Edge);
