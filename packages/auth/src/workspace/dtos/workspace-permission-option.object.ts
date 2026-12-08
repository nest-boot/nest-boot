import { Field, ObjectType } from "@nest-boot/graphql";

import { WorkspacePermission } from "../enums/workspace-permission.enum.js";

/** Configured workspace permission and its grant availability for the current principal. */
@ObjectType({
  description:
    "A configured workspace permission and whether the current caller is permitted to grant it.",
})
export class WorkspacePermissionOption {
  /** Configured permission value. */
  @Field(() => WorkspacePermission, {
    description: "Workspace permission represented by this option.",
  })
  permission!: WorkspacePermission;

  /** Whether the principal can assign this permission, subject to target-specific checks. */
  @Field(() => Boolean, {
    description:
      "Whether this permission falls within the current caller's workspace grant ceiling.",
  })
  grantable!: boolean;
}
