import { ObjectType } from "@nest-boot/graphql";

import { workspaceFileConnectionDefinition } from "../connections/workspace-file.connection-definition.js";

@ObjectType({
  isAbstract: true,
  description:
    "A paginated connection of workspace-owned files and pagination metadata.",
})
export class WorkspaceFileConnection
  extends workspaceFileConnectionDefinition.Connection {}
