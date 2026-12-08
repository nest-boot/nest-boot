import { ObjectType } from "@nest-boot/graphql";

import { workspaceInvitationConnectionDefinition } from "../connections/workspace-invitation.connection-definition.js";

/** A page of visible workspace invitations. */
@ObjectType({
  isAbstract: true,
  description:
    "A paginated connection of workspace invitations and pagination metadata.",
})
export class WorkspaceInvitationConnection
  extends workspaceInvitationConnectionDefinition.Connection {}
