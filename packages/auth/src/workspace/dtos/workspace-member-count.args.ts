import { ArgsType } from "@nest-boot/graphql";

import { workspaceMemberConnectionDefinition } from "../connections/workspace-member.connection-definition.js";

/** Workspace member count filters. */
@ArgsType()
export class WorkspaceMemberCountArgs
  extends workspaceMemberConnectionDefinition.CountArgs {}
