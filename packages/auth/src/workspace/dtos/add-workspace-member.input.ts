import { Field, InputType } from "@nest-boot/graphql";
import { ZodField } from "@nest-boot/validator";

import { WorkspaceMemberType } from "../enums/workspace-member-type.enum.js";
import { WorkspacePermission } from "../enums/workspace-permission.enum.js";
import { WorkspaceRole } from "../enums/workspace-role.enum.js";

/** Input for directly adding a workspace member. */
@InputType({
  description:
    "Identity type, contact details, and initial roles or permissions for directly adding a user or service account to the selected workspace.",
})
export class AddWorkspaceMemberInput {
  /** Identity type; omitted means a user membership. */
  @ZodField((z) => z.enum(WorkspaceMemberType).optional())
  @Field(() => WorkspaceMemberType, {
    nullable: true,
    description:
      "Member principal type (`USER` or `SERVICE_ACCOUNT`). Defaults to `USER` when omitted.",
  })
  type?: WorkspaceMemberType;

  /** Service account display name; required for SERVICE_ACCOUNT. */
  @ZodField((z) => z.string().trim().min(1).max(255).optional())
  @Field(() => String, {
    nullable: true,
    description:
      "Display name for the workspace member (required when `type` is `SERVICE_ACCOUNT`; defaults to the user's name for `USER`).",
  })
  name?: string;

  /** Initial roles; omitted uses the default role. Service accounts may use an empty list. */
  @ZodField((z) => z.array(z.string()).optional())
  @Field(() => [WorkspaceRole], {
    nullable: true,
    description:
      "Initial workspace roles to assign. Defaults to the configured default workspace role when omitted; service accounts may pass an empty list.",
  })
  roles?: WorkspaceRole[];

  /** Initial direct permissions, limited to the issuer's workspace grants. */
  @ZodField((z) => z.array(z.string()).optional())
  @Field(() => [WorkspacePermission], {
    nullable: true,
    description:
      "Additional explicit workspace permissions to grant directly to the member.",
  })
  permissions?: WorkspacePermission[];

  /** Email address of the existing login user; required for USER. */
  @ZodField((z) => z.email().max(255).nullish())
  @Field(() => String, {
    nullable: true,
    description:
      "Email address of an existing platform `User` account (required when `type` is `USER`).",
  })
  email?: string | null;
}
