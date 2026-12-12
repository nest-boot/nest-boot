import { ArgsType } from "@nest-boot/graphql";

import { workspaceCustomViewConnectionDefinition } from "../connections/workspace-custom-view.connection-definition.js";
@ArgsType()
export class WorkspaceCustomViewConnectionArgs
  extends workspaceCustomViewConnectionDefinition.ConnectionArgs {}
