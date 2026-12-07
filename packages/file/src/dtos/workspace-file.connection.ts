import { ObjectType } from "@nest-boot/graphql";

import { workspaceFileConnectionDefinition } from "../connections/workspace-file.connection-definition.js";

@ObjectType({ isAbstract: true })
export class WorkspaceFileConnection
  extends workspaceFileConnectionDefinition.Connection {}
