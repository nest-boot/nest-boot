import { Field, InputType, Int } from "@nest-boot/graphql";
import { ZodField } from "@nest-boot/validator";

import { WorkspaceRole } from "../enums/workspace-role.enum.js";

/** Input for creating a workspace invitation. */
@InputType({
  description:
    "Recipient email, initial roles, and optional expiration lifetime for inviting someone to join the selected workspace.",
})
export class CreateWorkspaceInvitationInput {
  /** Roles granted to the invited member upon joining. */
  @ZodField((z) => z.array(z.string()).min(1))
  @Field(() => [WorkspaceRole], {
    description:
      "Non-empty list of workspace roles granted to the invitee upon accepting.",
  })
  roles!: WorkspaceRole[];

  /** Email address authorized to accept the invitation. */
  @ZodField((z) => z.email().max(255))
  @Field(() => String, {
    description: "Email address authorized to accept the invitation.",
  })
  email!: string;

  /** WorkspaceInvitation lifetime in seconds. Defaults to 48 hours. */
  @ZodField((z) => z.number().int().min(1).optional())
  @Field(() => Int, {
    nullable: true,
    description:
      "Invitation validity duration in positive whole seconds. Defaults to 48 hours (172,800 seconds) when omitted.",
  })
  expiresIn?: number;
}
