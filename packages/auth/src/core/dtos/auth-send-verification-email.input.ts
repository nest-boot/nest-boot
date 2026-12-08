import { Field, InputType } from "@nest-boot/graphql";
import { ZodField } from "@nest-boot/validator";

/** Email-verification request input. */
@InputType({
  description:
    "Target email address and optional callback URL for sending an email verification message.",
})
export class AuthSendVerificationEmailInput {
  /** Email address to verify. */
  @ZodField((z) => z.email().max(255))
  @Field(() => String, {
    description: "Email address of the user account to verify.",
  })
  email!: string;

  /** URL used after email verification completes. */
  @ZodField((z) => z.string().optional())
  @Field(() => String, {
    nullable: true,
    description:
      "Optional client URL to redirect to after the verification link is clicked.",
  })
  callbackURL?: string;
}
