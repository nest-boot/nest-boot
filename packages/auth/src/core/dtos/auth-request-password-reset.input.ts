import { Field, InputType } from "@nest-boot/graphql";
import { ZodField } from "@nest-boot/validator";

/** Password-reset request input. */
@InputType({
  description:
    "Email address and optional redirect destination for requesting a password reset link.",
})
export class AuthRequestPasswordResetInput {
  /** Email address that owns the credential password. */
  @ZodField((z) => z.email().max(255))
  @Field(() => String, {
    description: "Email address of the account requesting a password reset.",
  })
  email!: string;

  /** URL that receives the password-reset token. */
  @ZodField((z) => z.string().optional())
  @Field(() => String, {
    nullable: true,
    description:
      "Optional client URL to which the password-reset link should direct the user.",
  })
  redirectTo?: string;
}
