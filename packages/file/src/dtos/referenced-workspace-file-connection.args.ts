import { ArgsType } from "@nest-boot/graphql";

import { workspaceFileConnectionDefinition } from "../connections/workspace-file.connection-definition.js";

@ArgsType()
export class ReferencedWorkspaceFileConnectionArgs
  extends workspaceFileConnectionDefinition.ConnectionArgs {}
