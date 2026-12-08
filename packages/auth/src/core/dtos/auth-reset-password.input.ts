import { Field, InputType } from "@nest-boot/graphql";
import { ZodField } from "@nest-boot/validator";

/** Password reset input. */
@InputType({
  description:
    "One-time reset token and replacement password for completing a password reset.",
})
export class AuthResetPasswordInput {
  /** Replacement password. */
  @ZodField((z) => z.string())
  @Field(() => String, {
    description:
      "New password meeting the active `passwordPolicy` length requirements.",
  })
  newPassword!: string;

  /** Token issued by the password-reset flow. */
  @ZodField((z) => z.string())
  @Field(() => String, {
    description: "One-time token delivered by the password-reset email.",
  })
  token!: string;
}
