import { ArgsType } from "@nest-boot/graphql";

import { workspaceInvitationConnectionDefinition } from "../connections/workspace-invitation.connection-definition.js";

/** Workspace invitation pagination arguments. */
@ArgsType()
export class WorkspaceInvitationConnectionArgs
  extends workspaceInvitationConnectionDefinition.ConnectionArgs {}
