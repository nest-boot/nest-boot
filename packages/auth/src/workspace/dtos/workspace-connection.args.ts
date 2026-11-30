import { ArgsType } from "@nest-boot/graphql";

import { workspaceConnectionDefinition } from "../connections/workspace.connection-definition.js";

/**
 * Workspace pagination arguments.
 */
@ArgsType()
export class WorkspaceConnectionArgs
  extends workspaceConnectionDefinition.ConnectionArgs {}
