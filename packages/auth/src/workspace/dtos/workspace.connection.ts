import { ObjectType } from "@nest-boot/graphql";

import { workspaceConnectionDefinition } from "../connections/workspace.connection-definition.js";

/**
 * A page of visible workspaces.
 */
@ObjectType({
  isAbstract: true,
  description: "A paginated connection of workspaces and pagination metadata.",
})
export class WorkspaceConnection
  extends workspaceConnectionDefinition.Connection {}
