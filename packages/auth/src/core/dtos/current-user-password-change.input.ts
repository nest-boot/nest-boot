import { Field, InputType } from "@nest-boot/graphql";
import { ZodField } from "@nest-boot/validator";

/** Current-user password change input. */
@InputType({
  description:
    "Current and replacement credentials for changing the signed-in user's password.",
})
export class CurrentUserPasswordChangeInput {
  /** Current password used to authorize the change. */
  @ZodField((z) => z.string())
  @Field(() => String, {
    description: "Current password verifying the signed-in user.",
  })
  currentPassword!: string;

  /** Replacement password. */
  @ZodField((z) => z.string())
  @Field(() => String, {
    description:
      "New password meeting the active `passwordPolicy` length requirements.",
  })
  newPassword!: string;

  /** Whether other sessions should be revoked. */
  @ZodField((z) => z.boolean().optional())
  @Field(() => Boolean, {
    nullable: true,
    description:
      "When true, revokes all other active sessions belonging to the current user.",
  })
  revokeOtherSessions?: boolean;
}
