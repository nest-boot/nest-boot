import { ArgsType } from "@nest-boot/graphql";

import { workspaceMemberConnectionDefinition } from "../connections/workspace-member.connection-definition.js";

/** Workspace member pagination arguments. */
@ArgsType()
export class WorkspaceMemberConnectionArgs
  extends workspaceMemberConnectionDefinition.ConnectionArgs {}
