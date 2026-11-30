import { ObjectType } from "@nest-boot/graphql";

import { workspaceInvitationConnectionDefinition } from "../connections/workspace-invitation.connection-definition.js";

/** A page of visible workspace invitations. */
@ObjectType({ isAbstract: true })
export class WorkspaceInvitationConnection
  extends workspaceInvitationConnectionDefinition.Connection {}
