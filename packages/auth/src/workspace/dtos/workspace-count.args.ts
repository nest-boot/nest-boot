import { ArgsType } from "@nest-boot/graphql";

import { workspaceConnectionDefinition } from "../connections/workspace.connection-definition.js";

/** Workspace count filters. */
@ArgsType()
export class WorkspaceCountArgs
  extends workspaceConnectionDefinition.CountArgs {}
