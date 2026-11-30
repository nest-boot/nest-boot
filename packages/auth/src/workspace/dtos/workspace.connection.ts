import { ObjectType } from "@nest-boot/graphql";

import { workspaceConnectionDefinition } from "../connections/workspace.connection-definition.js";

/**
 * A page of visible workspaces.
 */
@ObjectType({ isAbstract: true })
export class WorkspaceConnection
  extends workspaceConnectionDefinition.Connection {}
