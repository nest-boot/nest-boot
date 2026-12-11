import { ObjectType } from "@nest-boot/graphql";

import { workspaceCustomViewConnectionDefinition } from "../connections/workspace-custom-view.connection-definition.js";
@ObjectType({
  isAbstract: true,
  description: "A cursor-paginated list of workspace views.",
})
export class WorkspaceCustomViewConnection
  extends workspaceCustomViewConnectionDefinition.Connection {}
