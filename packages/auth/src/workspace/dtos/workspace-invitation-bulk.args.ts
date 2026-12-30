import { ArgsType } from "@nest-boot/graphql";

import { workspaceInvitationConnectionDefinition } from "../connections/workspace-invitation.connection-definition.js";

/** Selects workspace invitation records for a bulk mutation. */
@ArgsType()
export class WorkspaceInvitationBulkArgs
  extends workspaceInvitationConnectionDefinition.BulkArgs {}
