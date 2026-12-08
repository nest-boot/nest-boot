import { Field, ObjectType } from "@nest-boot/graphql";

import { WorkspaceApiKeyPermission } from "../enums/workspace-api-key-permission.enum.js";

/** A member API-key permission and whether the caller may grant it. */
@ObjectType({
  description:
    "A permission option in the workspace API-key catalog and whether the current caller can grant it.",
})
export class WorkspaceApiKeyPermissionOption {
  /** Permission from the complete member API-key catalog. */
  @Field(() => WorkspaceApiKeyPermission, {
    description: "Workspace API key permission represented by this option.",
  })
  permission!: WorkspaceApiKeyPermission;

  /** Includes configuration limits, user-identity requirements and the caller's grant ceiling. */
  @Field(() => Boolean, {
    description:
      "Whether the current caller is allowed to grant this permission on a workspace API key.",
  })
  grantable!: boolean;

  /** Whether configuration selects this permission by default, independently of grantability. */
  @Field(() => Boolean, {
    description:
      "Whether configuration selects this permission by default for new workspace API keys.",
  })
  default!: boolean;
}
