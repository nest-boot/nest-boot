import { Field, ObjectType } from "@nest-boot/graphql";

import { WorkspaceRole } from "../enums/workspace-role.enum.js";

/** Configured workspace role and its grant availability for the current principal. */
@ObjectType({
  description:
    "A configured workspace role and whether the current caller is permitted to assign it.",
})
export class WorkspaceRoleOption {
  /** Configured role name. */
  @Field(() => WorkspaceRole, {
    description: "Workspace role represented by this option.",
  })
  role!: WorkspaceRole;

  /** Whether the principal can assign this role, subject to target-specific checks. */
  @Field(() => Boolean, {
    description:
      "Whether this role falls within the current caller's workspace grant ceiling.",
  })
  grantable!: boolean;
}
