import { ObjectType } from "@nest-boot/graphql";

import { workspaceMemberConnectionDefinition } from "../connections/workspace-member.connection-definition.js";

/** A page of visible workspace members. */
@ObjectType({
  isAbstract: true,
  description:
    "A paginated connection of workspace members and pagination metadata.",
})
export class WorkspaceMemberConnection
  extends workspaceMemberConnectionDefinition.Connection {}
